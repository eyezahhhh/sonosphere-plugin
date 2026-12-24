import { TaskRunContext } from "@pipe-bomb/plugin-sdk";
import { PlaylistSyncBaseTask } from "./playlist-sync.base.task.js";

export class LovedTracksPlaylistSyncTask extends PlaylistSyncBaseTask<"loved-tracks"> {
	public readonly type = "loved-tracks";

	public isEnabled(userUuid: string): Promise<boolean> {
		return this.deps.userConfig.isLovedEnabled(userUuid);
	}

	public async sync(ctx: TaskRunContext): Promise<void> {
		const searchClient = await this.deps.getSearchClient();
		const cache = await this.deps.getMBCache();
		await this.forEachActiveUser(
			ctx,
			(userUuid) => this.isEnabled(userUuid),
			async (_token, username, userUuid, updateProgress) => {
				const listens = await this.deps.api.getLovedTracks(username);
				const advance = this.createProgressTracker(
					updateProgress,
					listens.length + 1,
				);

				const trackUuids: string[] = [];
				for (const listen of listens) {
					const uuid = await this.findTrack(listen.mbid, searchClient, cache);
					if (uuid) {
						trackUuids.push(uuid);
					}
					advance();
				}

				await this.syncPlaylist({
					userUuid,
					trackUuids,
					title: "Loved tracks",
					playlistKey: "loved",
				});
				advance();
			},
		);
	}
}
