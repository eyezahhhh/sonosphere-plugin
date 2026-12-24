export interface ListenPayload {
	listenedAt: number;
	trackName: string;
	artistName: string;
	releaseName?: string;
	recordingMbid?: string;
}

export interface SonosphereTrackMetadata {
	artist_name: string;
	track_name: string;
	release_name?: string;
	additional_info: {
		listening_from: string;
		recording_mbid?: string;
	};
}

export interface SonosphereListen {
	listened_at: number;
	track_metadata: SonosphereTrackMetadata;
}

export interface FingerprintEntry {
	fingerprint: string;
	userUuid: string;
	datePlayed: number;
	dateRecorded: number;
}

export interface PendingListen {
	payload: ListenPayload;
	entry: FingerprintEntry;
}

export interface RecordingMetadata {
	title: string;
	artistNames: string[];
	releaseName: string | null;
	isrcs: string[];
	durationSeconds: number | null;
}

export interface SonosphereMetadataArtist {
	name: string;
}

export interface SonosphereMetadataRecording {
	name: string;
	length: number | null;
	isrcs: string[] | null;
}

export interface SonosphereMetadataRelease {
	name: string | null;
}

export interface SonosphereMetadataEntry {
	artist: {
		name: string | null;
		artists: SonosphereMetadataArtist[] | null;
	} | null;
	recording: SonosphereMetadataRecording | null;
	release: SonosphereMetadataRelease | null;
}

export type SonosphereMetadataResponse = Record<string, SonosphereMetadataEntry>;

export interface SonospherePlaylist {
	annotation: string;
	creator: string;
	date: string;
	extension: any;
	identifier: string;
	title: string;
	track: SonosphereTrack[];
}

export interface SonosphereTrack {
	album: string;
	creator: string;
	duration: number; // ms
	extension: {
		"https://musicbrainz.org/doc/jspf#track": {
			added_at: string;
			added_by: string;
			additional_metadata: {
				artists: {
					artist_credit_name: string;
					artist_mbid: string;
					join_phrase: string;
				}[];
				caa_id?: number;
				caa_release_mbid?: string;
			};
			artist_identifiers: string[];
		};
	};
	identifier: string[];
	title: string;
}
