import type {
	DataClient,
	PlaybackHistoryClient,
	SavedAttribute,
	WritablePlaylistClient,
} from "@pipe-bomb/plugin-sdk";
import type { SonosphereApi } from "../api.js";
import type { SonosphereDb } from "../db.js";
import type { SonosphereUserConfig } from "../user-config.js";
import { SearchClient } from "sublimate";
import { MBIDMap } from "../mbid-map.js";
import { PlaylistMap } from "../playlist-map.js";
import { MusicBrainzCache } from "musicbrainz";

export interface SonosphereContext {
	api: SonosphereApi;
	db: SonosphereDb;
	userConfig: SonosphereUserConfig;
	dataClient: DataClient;
	historyClient: PlaybackHistoryClient;
	playlistClient: WritablePlaylistClient;
	idMap: MBIDMap;
	playlistMap: PlaylistMap;
	getSearchClient: () => Promise<SearchClient | null>;
	getMBCache: () => Promise<MusicBrainzCache | null>;
}

export interface MbIndexTrack {
	uuid: string;
	attributes: SavedAttribute[];
}

export type ListensSubTask = "all" | "new";
export type PlaylistsSubTask = "loved-tracks" | "recommendations";
