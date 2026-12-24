import type { AttributeValue } from "@pipe-bomb/plugin-sdk";
import { PlaylistTaskId } from "./types/playlist-task-id.type.js";

export const PLUGIN_ID = "sonosphere";
export const ATTRIBUTE_SOURCE_ID = "sonosphere";

export function buildPlaylistAttributes(
	userUuid: string,
	key: string,
	title: string,
	type: PlaylistTaskId,
	cover?: () => Promise<Buffer>,
): AttributeValue[] {
	const attributes: AttributeValue[] = [
		{ key: "title", value: title },
		{ key: "pipebomb_user_uuid", value: userUuid },
		{ key: "sonosphere_playlist_key", value: key },
		{ key: "sonosphere_playlist_type", value: type },
	];

	if (cover) {
		attributes.push({
			key: "thumb",
			value: {
				extension: "jpg",
				buffer: cover,
			},
		});
	}

	return attributes;
}
