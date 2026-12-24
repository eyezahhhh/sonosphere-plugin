import type { TaskRunContext } from "@pipe-bomb/plugin-sdk";
import type { SonosphereContext } from "../types/task.interface.js";
import type { MusicBrainzCache } from "musicbrainz";
import type { SearchAttribute, SearchClient } from "sublimate";
import { VARIOUS_ARTISTS_UUID } from "../const.js";

export abstract class BaseTask {
	constructor(protected readonly deps: SonosphereContext) {}

	protected async forEachActiveUser(
		context: TaskRunContext,
		isEnabled: (userUuid: string) => Promise<boolean>,
		callback: (
			token: string,
			username: string,
			userUuid: string,
			updateProgress: (percent: number) => void,
		) => Promise<void>,
	): Promise<void> {
		let processed = 0;

		const userCount = await this.deps.dataClient.getUserCount();
		await this.deps.dataClient.forEachUserId(async (userUuid) => {
			const token = await this.deps.userConfig.getToken(userUuid);
			const username = await this.deps.userConfig.getUsername(userUuid);
			const enabled = token ? await isEnabled(userUuid) : false;
			const slice = 1 / Math.max(userCount, 1);

			if (token && username && enabled) {
				await callback(token, username, userUuid, (percent) => {
					context.update(processed * slice + Math.min(1, percent) * slice);
				});
			}

			processed++;
			context.update(processed * slice);
		});
	}

	protected async findTrack(
		mbid: string,
		searchClient: SearchClient | null,
		cache: MusicBrainzCache | null,
	): Promise<string | null> {
		const trackUuids = this.deps.idMap.getTrackUuids(mbid);
		if (trackUuids.length) {
			return trackUuids[0] ?? null;
		}

		if (!searchClient || !cache) {
			return null;
		}

		let data;
		try {
			data = await cache.getRecording(mbid);
		} catch {
			return null;
		}

		if (!data.title) {
			return null;
		}

		const trackAttributes: SearchAttribute[] = [
			{
				key: "title",
				type: "string",
				value: data.title,
			},
		];
		if (data.length) {
			trackAttributes.push({
				key: "duration",
				type: "decimal",
				value: data.length / 1000,
			});
		}
		if (data.rating?.value) {
			trackAttributes.push({
				key: "rating",
				type: "decimal",
				value: data.rating.value,
			});
		}
		if (data.genres) {
			trackAttributes.push(
				...data.genres.map((genre) => ({
					key: "genre",
					type: "string" as const,
					value: genre.name,
				})),
			);
		}

		let isVariousArtists = false;
		const artistCredits: { id: string; name: string }[] = [];
		for (const credit of data["artist-credit"] ?? []) {
			const artist = credit.artist;
			if (!artist?.id) {
				continue;
			}

			if (artist.id == VARIOUS_ARTISTS_UUID) {
				if (!isVariousArtists) {
					isVariousArtists = true;
					trackAttributes.push({
						key: "artist",
						type: "string",
						value: "Various Artists",
					});
				}
			} else {
				artistCredits.push({ id: artist.id, name: artist.name });
			}
		}

		const artists: SearchAttribute[][] = await Promise.all(
			artistCredits.map(async ({ id, name }): Promise<SearchAttribute[]> => {
				const artistAttributes: SearchAttribute[] = [
					{
						key: "name",
						type: "string",
						value: name,
					},
				];

				try {
					const artistData = await cache.getArtist(id);
					if (artistData.genres) {
						artistAttributes.push(
							...artistData.genres.map((genre) => ({
								key: "genre",
								type: "string" as const,
								value: genre.name,
							})),
						);
					}
					if (artistData.area) {
						artistAttributes.push({
							key: "area",
							type: "string",
							value: artistData.area.name,
						});
						if (artistData.area["iso-3166-1-codes"]) {
							artistAttributes.push(
								...artistData.area["iso-3166-1-codes"].map((code) => ({
									key: "area_code",
									type: "string" as const,
									value: code,
								})),
							);
						}
					}
					if (artistData.disambiguation) {
						artistAttributes.push({
							key: "disambiguation",
							type: "string",
							value: artistData.disambiguation,
						});
					}
				} catch {
					// Keep name-only attributes when artist metadata is unavailable.
				}

				return artistAttributes;
			}),
		);

		const album = this.buildAlbumAttributes(data);

		const result = await searchClient.findTrack({
			title: data.title,
			artists,
			album,
			attributes: trackAttributes,
		});

		if (!result) {
			return null;
		}

		let uuid: string | null;
		if (result.ephemeral) {
			uuid = await this.deps.dataClient.saveTrack(
				{
					pluginId: result.source.pluginId,
					libraryId: result.source.source.getLibraryHandler().id,
					trackId: result.track.id,
				},
				null,
			);
		} else {
			uuid = result.track.uuid;
		}

		if (uuid) {
			this.deps.idMap.addTrackUuid(mbid, uuid);
		}

		return uuid;
	}

	private buildAlbumAttributes(
		data: Awaited<ReturnType<MusicBrainzCache["getRecording"]>>,
	): SearchAttribute[] | undefined {
		const release = data.releases?.[0];
		if (!release) {
			return undefined;
		}

		const releaseGroup = release["release-group"];
		const album: SearchAttribute[] = [
			{
				key: "title",
				type: "string",
				value: releaseGroup?.title ?? release.title,
			},
		];

		const firstReleaseDate =
			releaseGroup?.["first-release-date"] ?? release.date;
		if (firstReleaseDate) {
			const year = new Date(firstReleaseDate).getUTCFullYear();
			if (!Number.isNaN(year)) {
				album.push({
					key: "year",
					type: "integer",
					value: year,
				});
			}
		}

		const albumCredits =
			releaseGroup?.["artist-credit"] ?? release["artist-credit"];
		if (
			albumCredits?.some((credit) => credit.artist?.id == VARIOUS_ARTISTS_UUID)
		) {
			album.push({
				key: "artist",
				type: "string",
				value: "Various Artists",
			});
		}

		return album;
	}

	dispose(): void {}
}
