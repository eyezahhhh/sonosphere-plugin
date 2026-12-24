import { setDefaultResultOrder } from "node:dns";
import type PipeBomb from "@pipe-bomb/plugin-sdk";
import { SonosphereApi } from "./api.js";

setDefaultResultOrder("ipv4first");
import { SonosphereDb } from "./db.js";
import { SonosphereUserConfig } from "./user-config.js";
import path from "node:path";
import { SonosphereAttributeSource } from "./sonosphere.attribute-source.js";
import { SonosphereExternalUrlSource } from "./sonosphere.external-url-source.js";
import { PLAYLIST_BOT_ID } from "./const/playlist-bot-id.const.js";
import type { SonosphereContext } from "./types/task.interface.js";
import { SublimatePlugin } from "sublimate";
import { MBIDMap } from "./mbid-map.js";
import { PlaylistMap } from "./playlist-map.js";
import { BaseTask } from "./task/base.task.js";
import { ListensTask } from "./task/upload-listens.task.js";
import { LovedTracksPlaylistSyncTask } from "./task/loved-tracks.playlist-sync.task.js";
import { PlaylistsTask } from "./task/playlists.task.js";
import { MusicBrainzPlugin } from "musicbrainz";
import { RecommendedTracksPlaylistSyncTask } from "./task/recommended-tracks.playlist-sync.task.js";
import { PlaylistTaskId } from "./types/playlist-task-id.type.js";
import { PlaylistSyncBaseTask } from "./task/playlist-sync.base.task.js";
import { RemoveUnusedPlaylistsTask } from "./task/remove-unused-playlists.task.js";

export default class Plugin implements PipeBomb.Plugin {
	private ctx: PipeBomb.PluginApiContext | null = null;
	private db: SonosphereDb | null = null;
	private api: SonosphereApi | null = null;
	private userConfig: SonosphereUserConfig | null = null;
	private tasks: BaseTask[] = [];

	async enable(ctx: PipeBomb.PluginApiContext): Promise<void> {
		this.ctx = ctx;

		ctx.registerLanguageDirectory("lang");
		ctx.registerIconDirectory("icons");

		const cacheDir = await ctx.requestCacheDirectory();
		const dbPath = path.join(cacheDir, "sonosphere.db");

		const db = new SonosphereDb(dbPath);
		this.db = db;

		const api = new SonosphereApi();
		this.api = api;

		const userConfig = new SonosphereUserConfig(db);
		this.userConfig = userConfig;

		ctx.registerUserConfigManager("sonosphere", userConfig);

		const idMap = new MBIDMap(ctx.getDataClient());
		const playlistMap = new PlaylistMap();

		const context: SonosphereContext = {
			api,
			db,
			userConfig,
			dataClient: ctx.getDataClient(),
			historyClient: ctx.getPlaybackHistoryClient(),
			playlistClient: ctx.getPlaylistClient({
				id: PLAYLIST_BOT_ID,
				name: "Sonosphere",
			}),
			idMap,
			playlistMap,
			getSearchClient: () => this.getSearchClient(),
			getMBCache: () => this.getMusicBrainzApi(),
		};

		ctx.registerAttributeSource(new SonosphereAttributeSource());

		const listensTask = new ListensTask(context);

		const playlistTasks: {
			[key in PlaylistTaskId]: PlaylistSyncBaseTask<key>;
		} = {
			"loved-tracks": new LovedTracksPlaylistSyncTask(context),
			recommendations: new RecommendedTracksPlaylistSyncTask(context),
		};

		const playlistsTask = new PlaylistsTask(context, playlistTasks);
		// const syncMapTask = new SyncMapTask(context);

		const removeUnusedPlaylistsTask = new RemoveUnusedPlaylistsTask(
			context,
			playlistTasks,
		);

		this.tasks = [
			listensTask,
			playlistsTask,
			removeUnusedPlaylistsTask,
			// syncMapTask
		];

		ctx.registerTask(listensTask);
		ctx.registerTask(playlistsTask);
		ctx.registerTask(removeUnusedPlaylistsTask);
		// ctx.registerTask(syncMapTask);

		ctx.registerExternalUrlSource(new SonosphereExternalUrlSource());
	}

	disable(): void {
		for (const task of this.tasks) {
			task.dispose();
		}
		this.tasks = [];

		this.userConfig?.dispose();
		this.userConfig = null;
		this.api = null;

		this.db?.close();
		this.db = null;
		this.ctx = null;
	}

	private async getSearchClient() {
		if (!this.ctx) {
			return null;
		}

		const plugin = await this.ctx.getPlugin<SublimatePlugin>("sublimate");
		return plugin?.getSearchClient() ?? null;
	}

	private async getMusicBrainzApi() {
		if (!this.ctx) {
			return null;
		}

		const plugin = await this.ctx.getPlugin<MusicBrainzPlugin>("musicbrainz");
		return plugin?.getApi() ?? null;
	}
}
