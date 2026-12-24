import { DataClient } from "@pipe-bomb/plugin-sdk";

export class MBIDMap {
	private idMap = new Map<string, Set<string>>();

	constructor(private readonly dataClient: DataClient) {}

	public async buildMap(onProgress: (percent: number) => void) {
		const map = new Map<string, Set<string>>();
		const uuids: string[] = [];

		for (const {
			pluginId,
			libraryId,
		} of this.dataClient.getLibraryHandlerIds()) {
			await this.dataClient.forEachTrackId(
				pluginId,
				libraryId,
				(_trackId, trackUuid) => {
					uuids.push(trackUuid);
				},
			);
		}

		const BATCH = 500;
		for (let i = 0; i < uuids.length; i += BATCH) {
			onProgress(i / uuids.length);

			const tracks = await this.dataClient.getTracks(
				uuids.slice(i, i + BATCH),
				{
					relations: { identities: true },
				},
			);

			for (const track of tracks) {
				for (const identity of track.identities ?? []) {
					if (identity.identityId === "musicbrainz_recording_id") {
						const set = map.get(identity.identity) ?? new Set<string>();
						set.add(track.uuid);
						map.set(identity.identity, set);
					}
				}
			}
		}

		this.idMap = map;
	}

	getTrackUuids(mbid: string) {
		return [...(this.idMap.get(mbid) ?? [])];
	}

	addTrackUuid(mbid: string, uuid: string) {
		const set = this.idMap.get(mbid) ?? new Set<string>();
		set.add(uuid);
		this.idMap.set(mbid, set);
	}
}
