import Axios, { type AxiosInstance } from "axios";
import type {
	SonosphereListen,
	SonosphereMetadataResponse,
	SonospherePlaylist,
	SonosphereTrackMetadata,
	ListenPayload,
	RecordingMetadata,
} from "./types/listen.interface.js";
import { rethrowAxiosError } from "./util/error.util.js";

const METADATA_BATCH_SIZE = 100;

export class SonosphereApi {
	private readonly http: AxiosInstance = Axios.create({
		baseURL: "https://sonosphere.fm",
		family: 4,
	});

	async submitListens(
		token: string,
		listens: ListenPayload[],
		listenType: "import" | "single" = "import",
	): Promise<void> {
		const payload: SonosphereListen[] = listens.map((listen) => {
			const additionalInfo: SonosphereTrackMetadata["additional_info"] = {
				listening_from: "Pipe Bomb",
			};

			if (listen.recordingMbid !== undefined) {
				additionalInfo.recording_mbid = listen.recordingMbid;
			}

			const trackMetadata: SonosphereTrackMetadata = {
				artist_name: listen.artistName,
				track_name: listen.trackName,
				additional_info: additionalInfo,
			};

			if (listen.releaseName !== undefined) {
				trackMetadata.release_name = listen.releaseName;
			}

			return {
				listened_at: listen.listenedAt,
				track_metadata: trackMetadata,
			};
		});

		try {
			await this.http.post(
				"/1/submit-listens",
				{
					listen_type: listenType,
					payload,
				},
				{
					headers: {
						Authorization: `Token ${token}`,
					},
				},
			);
		} catch (error) {
			rethrowAxiosError(error);
		}
	}

	async getLovedTracks(
		username: string,
		count: number = 100,
		offset: number = 0,
	): Promise<{ mbid: string; listenedAt: number }[]> {
		let response;
		try {
			response = await this.http.get<{
				feedback: Array<{ recording_mbid: string | null; created: number }>;
			}>(`/1/feedback/user/${username}/get-feedback`, {
				params: { score: 1, count, offset },
			});
		} catch (error) {
			rethrowAxiosError(error);
		}

		const results: { mbid: string; listenedAt: number }[] = [];

		for (const entry of response.data.feedback) {
			if (entry.recording_mbid === null || entry.recording_mbid === undefined) {
				continue;
			}

			results.push({
				mbid: entry.recording_mbid,
				listenedAt: entry.created,
			});
		}

		return results;
	}

	async getRecommendedPlaylists(username: string) {
		const response = await this.http.get<{
			count: number;
			offset: number;
			playlist_count: number;
			playlists: { playlist: SonospherePlaylist }[];
		}>(`/1/user/${username}/playlists/createdfor`);
		return response.data.playlists.map((playlist) => playlist.playlist);
	}

	async getPlaylist(playlistId: string, fetchMetadata: boolean = true) {
		const response = await this.http.get<{ playlist: SonospherePlaylist }>(
			`/1/playlist/${playlistId}`,
			{ params: { fetch_metadata: fetchMetadata } },
		);
		return response.data.playlist;
	}
}
