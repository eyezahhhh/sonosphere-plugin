import {
	PlaybackHistoryEntry,
	SavedTrack,
	SubTask,
	TaskRunContext,
} from "@pipe-bomb/plugin-sdk";
import { ListensSubTask } from "../types/task.interface.js";
import { BaseTask } from "./base.task.js";
import {
	FingerprintEntry,
	ListenPayload,
	PendingListen,
} from "../types/listen.interface.js";
import { computeFingerprint } from "../util/fingerprint.util.js";
import { getStringAttr } from "../util/attribute.util.js";

export class ListensTask extends BaseTask implements SubTask<ListensSubTask> {
	readonly id = "upload-listens";
	readonly resumable = false;

	getSubTasks(): readonly ListensSubTask[] {
		return ["all", "new"];
	}

	async run(context: TaskRunContext, subTaskId: ListensSubTask): Promise<void> {
		await this.upload(context, subTaskId);
	}

	private async upload(
		context: TaskRunContext,
		mode: ListensSubTask,
	): Promise<void> {
		const skipExisting = mode === "new";

		await this.forEachActiveUser(
			context,
			(userUuid) => this.deps.userConfig.isScrobbleEnabled(userUuid),
			async (token, _username, userUuid, updateProgress) => {
				let offset = 0;
				let pending: PendingListen[] = [];
				const allFingerprints: FingerprintEntry[] = [];

				const flush = async () => {
					if (!pending.length) {
						return;
					}

					await this.deps.api.submitListens(
						token,
						pending.map((item) => item.payload),
						"import",
					);

					if (skipExisting) {
						this.deps.db.insertFingerprints(pending.map((item) => item.entry));
					}

					pending = [];
				};

				while (true) {
					const result = await this.deps.historyClient.getUserHistory(
						userUuid,
						{ amount: 100, offset },
					);

					if (result.entries.length === 0) {
						break;
					}

					const trackUuids = [
						...new Set(result.entries.map((entry) => entry.trackUuid)),
					];
					const tracks = await this.deps.dataClient.getTracks(trackUuids, {
						relations: {
							attributes: true,
							artists: { attributes: true },
							albums: { attributes: true },
							identities: true,
						},
					});
					const tracksByUuid = new Map(
						tracks.map((track) => [track.uuid, track]),
					);

					for (const historyEntry of result.entries) {
						const fingerprint = computeFingerprint(historyEntry);

						if (skipExisting && this.deps.db.hasFingerprint(fingerprint)) {
							continue;
						}

						const savedTrack = tracksByUuid.get(historyEntry.trackUuid);
						if (!savedTrack) {
							continue;
						}

						const payload = this.buildListenPayload(
							historyEntry,
							savedTrack,
						);

						const entry: FingerprintEntry = {
							fingerprint,
							userUuid,
							datePlayed: historyEntry.datePlayed.getTime(),
							dateRecorded: historyEntry.dateRecorded.getTime(),
						};

						if (!skipExisting) {
							allFingerprints.push(entry);
						}

						pending.push({ payload, entry });

						if (pending.length >= 1000) {
							await flush();
						}
					}

					offset += result.entries.length;
					updateProgress(
						result.total > 0
							? Math.min(1, offset / result.total)
							: 1,
					);
				}

				await flush();

				if (!skipExisting) {
					this.deps.db.clearFingerprints(userUuid);
					this.deps.db.insertFingerprints(allFingerprints);
				}
			},
		);
	}

	private buildListenPayload(
		entry: PlaybackHistoryEntry,
		savedTrack: SavedTrack,
	): ListenPayload {
		const artistNames: string[] = [];
		for (const artistTrack of savedTrack.artists ?? []) {
			const name = getStringAttr(artistTrack.artist?.attributes, "name");
			if (name) {
				artistNames.push(name);
			}
		}
		const artistName =
			artistNames.length > 0 ? artistNames.join(", ") : "Unknown Artist";

		let releaseName: string | undefined;
		const firstAlbum = (savedTrack.albums ?? [])[0];
		if (firstAlbum?.album) {
			releaseName = getStringAttr(firstAlbum.album.attributes, "title");
		}

		const payload: ListenPayload = {
			listenedAt: Math.floor(entry.datePlayed.getTime() / 1000),
			trackName: savedTrack.title,
			artistName,
		};

		if (releaseName !== undefined) {
			payload.releaseName = releaseName;
		}

		const recordingMbid = savedTrack.identities?.find(
			(i) => i.identityId === "musicbrainz_recording_id",
		)?.identity;
		if (recordingMbid !== undefined) {
			payload.recordingMbid = recordingMbid;
		}

		return payload;
	}
}
