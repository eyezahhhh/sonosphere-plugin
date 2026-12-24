import { SubTask, TaskRunContext } from "@pipe-bomb/plugin-sdk";
import { PlaylistTaskId } from "../types/playlist-task-id.type.js";
import { PlaylistSyncBaseTask } from "./playlist-sync.base.task.js";
import { BaseTask } from "./base.task.js";
import { SonosphereContext } from "../types/task.interface.js";

export class PlaylistsTask extends BaseTask implements SubTask<PlaylistTaskId> {
	public readonly id = "create-playlists";
	public readonly resumable = false;

	constructor(
		deps: SonosphereContext,
		private readonly subtasks: Record<
			PlaylistTaskId,
			PlaylistSyncBaseTask<PlaylistTaskId>
		>,
	) {
		super(deps);
	}

	getSubTasks(): readonly PlaylistTaskId[] {
		return ["loved-tracks", "recommendations"];
	}

	async run(context: TaskRunContext, subTaskId: PlaylistTaskId): Promise<void> {
		// todo: find a better way of doing this
		await this.deps.playlistMap.buildMap(this.deps.playlistClient, () => {});
		await this.deps.idMap.buildMap(() => {});

		const subtask = this.subtasks[subTaskId];
		return subtask.sync(context);
	}
}
