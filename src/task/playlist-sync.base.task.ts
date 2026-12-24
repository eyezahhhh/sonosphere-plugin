import { SavedAttributeValues, TaskRunContext } from "@pipe-bomb/plugin-sdk";
import { BaseTask } from "./base.task.js";
import {
	ATTRIBUTE_SOURCE_ID,
	buildPlaylistAttributes,
} from "../playlist-mapping.js";
import { COVER_COLLAGE_SIZE, createPlaylistCover } from "../util/cover.util.js";
import { PlaylistTaskId } from "../types/playlist-task-id.type.js";

export abstract class PlaylistSyncBaseTask<
	T extends PlaylistTaskId,
> extends BaseTask {
	public abstract readonly type: T;

	public abstract isEnabled(userUuid: string): Promise<boolean>;

	protected createProgressTracker(
		updateProgress: (percent: number) => void,
		totalUnits: number,
	): () => void {
		let completed = 0;

		return () => {
			completed++;

			if (totalUnits > 0) {
				updateProgress(Math.min(1, completed / totalUnits));
			}
		};
	}

	protected async syncPlaylist(options: {
		playlistKey: string;
		userUuid: string;
		trackUuids: string[];
		title: string;
	}) {
		const { playlistKey, userUuid, trackUuids, title } = options;

		const coverSlice = trackUuids.slice(0, 10);
		const covers: SavedAttributeValues["buffer"][] = [];
		if (coverSlice.length) {
			const tracks = await this.deps.dataClient.getTracks(coverSlice, {
				relations: {
					attributes: true,
				},
			});
			for (let i = 0; i < tracks.length && covers.length < 4; i++) {
				for (const attribute of tracks[i]?.attributes ?? []) {
					if (
						attribute.key === "front" &&
						attribute.type === "buffer" &&
						attribute.values.length
					) {
						covers.push(attribute.values[0]!);
					}
				}
			}
		}

		const attributes = buildPlaylistAttributes(
			userUuid,
			playlistKey,
			title,
			this.type,
			this.buildCover(covers),
		);

		let uuid = this.deps.playlistMap
			.getWithUser(userUuid)
			.find((record) => record.key == playlistKey)?.uuid;

		if (uuid) {
			await this.deps.playlistClient.updatePlaylistAttributes(
				uuid,
				ATTRIBUTE_SOURCE_ID,
				attributes,
			);
		} else {
			uuid = await this.deps.playlistClient.createPlaylist({
				attributes: {
					sourceId: ATTRIBUTE_SOURCE_ID,
					attributes,
				},
			});
		}
		await this.deps.playlistClient.addPlaylistMember(uuid, userUuid, "viewer");
		await this.deps.playlistClient.updatePlaylistVisibility(uuid, "unlisted");

		const playlist = await this.deps.playlistClient.getPlaylist(uuid, {
			relations: { tracks: true },
		});
		const currentUuids = new Set(
			(playlist?.tracks ?? []).map((track) => track.trackUuid),
		);
		const newUuids = new Set(trackUuids);

		const toAdd = trackUuids.filter((u) => !currentUuids.has(u));
		const toRemove = [...currentUuids].filter((u) => !newUuids.has(u));

		if (toAdd.length > 0) {
			await this.deps.playlistClient.addToPlaylist(uuid, toAdd);
		}
		if (toRemove.length > 0) {
			await this.deps.playlistClient.removeFromPlaylist(uuid, toRemove);
		}

		return uuid;
	}

	private buildCover(
		covers: SavedAttributeValues["buffer"][],
	): (() => Promise<Buffer>) | undefined {
		const unique = new Map<string, SavedAttributeValues["buffer"]>();
		for (const cover of covers) {
			if (!unique.has(cover.uuid)) {
				unique.set(cover.uuid, cover);
			}
		}

		const all = [...unique.values()];
		if (!all.length) {
			return undefined;
		}

		const selected =
			all.length >= COVER_COLLAGE_SIZE
				? all.slice(0, COVER_COLLAGE_SIZE)
				: all.slice(0, 1);

		return async () => {
			const buffers: Buffer[] = [];
			for (const cover of selected) {
				const resource = await this.deps.dataClient.getResource(
					cover.uuid,
					cover.extension,
				);
				if (resource) {
					buffers.push(resource);
				}
			}

			if (!buffers.length) {
				throw new Error("No cover resources could be read");
			}

			return createPlaylistCover(buffers);
		};
	}

	public abstract sync(ctx: TaskRunContext): Promise<void>;
}
