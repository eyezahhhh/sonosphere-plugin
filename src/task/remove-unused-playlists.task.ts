import { SimpleTask, TaskRunContext } from "@pipe-bomb/plugin-sdk";
import { BaseTask } from "./base.task.js";
import { PlaylistRecord } from "../playlist-map.js";
import { SonosphereContext } from "../types/task.interface.js";
import { PlaylistTaskId } from "../types/playlist-task-id.type.js";
import { PlaylistSyncBaseTask } from "./playlist-sync.base.task.js";
import { getStringAttr } from "../util/attribute.util.js";

export class RemoveUnusedPlaylistsTask extends BaseTask implements SimpleTask {
	public readonly id = "remove-unused-playlists";
	public readonly resumable = false;

	constructor(
		deps: SonosphereContext,
		private readonly playlistTasks: Record<
			PlaylistTaskId,
			PlaylistSyncBaseTask<PlaylistTaskId>
		>,
	) {
		super(deps);
	}

	async run(context: TaskRunContext): Promise<void> {
		await this.deps.playlistMap.buildMap(this.deps.playlistClient, () => {});

		const rejects = this.deps.playlistMap.getRejectedPlaylists();
		for (const rejectUuid of rejects) {
			await this.deps.playlistClient.deletePlaylist(rejectUuid);
		}

		const remainingPlaylists = this.deps.playlistMap.getAll();
		const userMap = new Map<string, Set<PlaylistRecord>>();
		for (const playlist of remainingPlaylists) {
			const set = userMap.get(playlist.userUuid);
			if (set) {
				set.add(playlist);
			} else {
				userMap.set(playlist.userUuid, new Set([playlist]));
			}
		}

		for (const [userUuid, playlistRecords] of userMap) {
			const token = await this.deps.userConfig.getToken(userUuid);
			const username = await this.deps.userConfig.getUsername(userUuid);
			if (!token || !username) {
				for (const record of playlistRecords) {
					this.deps.playlistClient.deletePlaylist(record.uuid);
				}
				continue;
			}

			const playlists = await this.deps.playlistClient.getPlaylists(
				Array.from(playlistRecords).map((record) => record.uuid),
				{
					relations: {
						attributes: true,
					},
				},
			);

			const enabledFeatures = new Set<string>();
			for (const task of Object.values(this.playlistTasks)) {
				if (await task.isEnabled(userUuid)) {
					enabledFeatures.add(task.type);
				}
			}

			for (const playlist of playlists) {
				const type = getStringAttr(
					playlist.attributes,
					"sonosphere_playlist_type",
				);
				if (!type || !enabledFeatures.has(type)) {
					await this.deps.playlistClient.deletePlaylist(playlist.uuid);
				}
			}
		}
	}
}
