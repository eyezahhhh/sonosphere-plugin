import { TaskRunContext } from "@pipe-bomb/plugin-sdk";
import { PlaylistSyncBaseTask } from "./playlist-sync.base.task.js";

const SONOSPHERE_PLAYLIST_PREFIX = "https://sonosphere.fm/playlist/";
const MB_RECORDING_PREFIX = "https://musicbrainz.org/recording/";

export class RecommendedTracksPlaylistSyncTask extends PlaylistSyncBaseTask<"recommendations"> {
	public readonly type = "recommendations";

	public isEnabled(userUuid: string): Promise<boolean> {
		return this.deps.userConfig.isRecommendationsEnabled(userUuid);
	}

	public async sync(ctx: TaskRunContext): Promise<void> {
		const searchClient = await this.deps.getSearchClient();
		const cache = await this.deps.getMBCache();
		await this.forEachActiveUser(
			ctx,
			(userUuid) => this.isEnabled(userUuid),
			async (_token, username, userUuid, updateProgress) => {
				const summaries = await this.deps.api.getRecommendedPlaylists(username);
				const playlistIds = summaries
					.map((playlist) => playlist.identifier)
					.filter((identifier) =>
						identifier.startsWith(SONOSPHERE_PLAYLIST_PREFIX),
					)
					.map((identifier) =>
						identifier.substring(SONOSPHERE_PLAYLIST_PREFIX.length),
					);

				if (!playlistIds.length) {
					return;
				}

				// Full playlists are needed anyway, and they give us the real
				// track counts to weight progress against.
				const playlists = await Promise.all(
					playlistIds.map((playlistId) =>
						this.deps.api.getPlaylist(playlistId, false),
					),
				);

				const totalTracks = playlists.reduce(
					(total, playlist) => total + playlist.track.length,
					0,
				);
				const advance = this.createProgressTracker(
					updateProgress,
					totalTracks + playlists.length,
				);

				for (const playlist of playlists) {
					const trackUuids: string[] = [];

					for (const track of playlist.track) {
						const recordingId = track.identifier
							.find((identifier) => identifier.startsWith(MB_RECORDING_PREFIX))
							?.substring(MB_RECORDING_PREFIX.length);

						if (recordingId) {
							const uuid = await this.findTrack(
								recordingId,
								searchClient,
								cache,
							);
							if (uuid) {
								trackUuids.push(uuid);
							}
						}

						advance();
					}

					await this.syncPlaylist({
						playlistKey: playlist.identifier.substring(
							SONOSPHERE_PLAYLIST_PREFIX.length,
						),
						userUuid,
						trackUuids,
						title: playlist.title,
					});

					advance();
				}
			},
		);
	}
}
