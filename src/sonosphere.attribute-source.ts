import {
	AlbumInformationHelper,
	AlbumMetadata,
	ArtistInformationHelper,
	ArtistMetadata,
	AttributeSource,
	AttributeSourceApiContext,
	TrackAttributionHelper,
	TrackMetadata,
} from "@pipe-bomb/plugin-sdk";

export class SonosphereAttributeSource implements AttributeSource {
	id = "sonosphere";

	enable(api: AttributeSourceApiContext): void {
		api.registerPlaylistAttributes([
			{
				type: "string",
				key: "title",
				supportsMultiple: false,
			},
			{
				type: "string",
				key: "pipebomb_user_uuid",
				supportsMultiple: false,
			},
			{
				type: "string",
				key: "sonosphere_playlist_key",
				supportsMultiple: false,
			},
			{
				type: "string",
				key: "sonosphere_playlist_type",
				supportsMultiple: false,
			},
			{
				type: "buffer",
				key: "thumb",
				supportsMultiple: false,
			},
		]);
	}

	getName(): string {
		return "Sonosphere";
	}

	async getTrackAttributeValues(
		_helper: TrackAttributionHelper,
	): Promise<TrackMetadata> {
		return {
			artists: null,
			attributes: null,
		};
	}

	async getArtistAttributeValues(
		_helper: ArtistInformationHelper,
	): Promise<ArtistMetadata> {
		return {
			attributes: null,
		};
	}

	async getAlbumAttributeValues(
		_helper: AlbumInformationHelper,
	): Promise<AlbumMetadata> {
		return {
			artists: null,
			attributes: null,
		};
	}
}
