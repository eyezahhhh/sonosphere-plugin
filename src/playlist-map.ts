import { ReadOnlyPlaylistClient } from "@pipe-bomb/plugin-sdk";
import { PLUGIN_ID } from "./playlist-mapping.js";
import { PLAYLIST_BOT_ID } from "./const/playlist-bot-id.const.js";
import { getStringAttr } from "./util/attribute.util.js";

export interface PlaylistRecord {
	uuid: string;
	key: string;
	userUuid: string;
}

export class PlaylistMap {
	private readonly byUser = new Map<string, Set<PlaylistRecord>>();
	private readonly byKey = new Map<string, Set<PlaylistRecord>>();
	private readonly rejects = new Set<string>();

	constructor() {}

	public async buildMap(
		client: ReadOnlyPlaylistClient,
		onProgress: (percent: number) => void,
	) {
		const uuids = await client.getBotPlaylistUuids(PLUGIN_ID, PLAYLIST_BOT_ID);

		const playlists = await client.getPlaylists(uuids, {
			relations: {
				attributes: true,
			},
		});

		this.rejects.clear();
		this.byUser.clear();
		this.byKey.clear();

		for (const [index, playlist] of playlists.entries()) {
			onProgress(index / playlists.length);

			const userUuid = getStringAttr(playlist.attributes, "pipebomb_user_uuid");
			const key = getStringAttr(
				playlist.attributes,
				"sonosphere_playlist_key",
			);

			if (!userUuid || !key) {
				this.rejects.add(playlist.uuid);
				continue;
			}

			const record: PlaylistRecord = {
				uuid: playlist.uuid,
				key,
				userUuid,
			};

			const userMap = this.byUser.get(userUuid);
			if (userMap) {
				userMap.add(record);
			} else {
				this.byUser.set(userUuid, new Set([record]));
			}

			const keyMap = this.byKey.get(key);
			if (keyMap) {
				keyMap.add(record);
			} else {
				this.byKey.set(key, new Set([record]));
			}
		}
	}

	public getRejectedPlaylists() {
		return [...this.rejects];
	}

	public getWithKey(key: string) {
		return [...(this.byKey.get(key) ?? [])];
	}

	public getWithUser(userUuid: string) {
		return [...(this.byUser.get(userUuid) ?? [])];
	}

	public getAll() {
		return Array.from(this.byUser.values().flatMap((set) => set.values()));
	}
}
