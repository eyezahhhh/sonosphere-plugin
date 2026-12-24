import type {
	UserConfigManager,
	UserConfigManagerApiContext,
	ConfigNode,
} from "@pipe-bomb/plugin-sdk";
import { SonosphereDb } from "./db.js";

export class SonosphereUserConfig implements UserConfigManager {
	private ctx: UserConfigManagerApiContext | null = null;

	constructor(private readonly db: SonosphereDb) {}

	private get context(): UserConfigManagerApiContext {
		if (!this.ctx) {
			throw new Error("Sonosphere user config is not enabled");
		}
		return this.ctx;
	}

	enable(ctx: UserConfigManagerApiContext): void {
		this.ctx = ctx;
	}

	dispose(): void {
		this.ctx = null;
	}

	canUserAccess(_userUuid: string): boolean {
		return true;
	}

	async getConfigOptions(userUuid: string): Promise<ConfigNode | null> {
		const token = await this.getToken(userUuid);
		const username = await this.getUsername(userUuid);
		const scrobble = await this.isScrobbleEnabled(userUuid);
		const loved = await this.isLovedEnabled(userUuid);
		const recommendations = await this.isRecommendationsEnabled(userUuid);

		return {
			type: "section",
			children: [
				{
					type: "section",
					children: [
						{
							type: "text",
							id: "token",
							name: "Sonosphere User Token",
							value: token ?? "",
							placeholder: "your-token-here",
						},
						{
							type: "text",
							id: "username",
							name: "Sonosphere Username",
							value: username ?? "",
							placeholder: "your-username",
						},
						{
							type: "heading",
							size: "sm",
							content: "Sync options",
						},
						{
							type: "section",
							horizontal: true,
							children: [
								{
									type: "checkbox",
									id: "scrobble_enabled",
									checked: scrobble,
								},
								{
									type: "markdown",
									content: "Scrobble to Sonosphere",
								},
							],
						},
						{
							type: "section",
							horizontal: true,
							children: [
								{
									type: "checkbox",
									id: "loved_enabled",
									checked: loved,
								},
								{
									type: "markdown",
									content: 'Create "Loved Tracks" playlist',
								},
							],
						},
						{
							type: "section",
							horizontal: true,
							children: [
								{
									type: "checkbox",
									id: "recs_enabled",
									checked: recommendations,
								},
								{
									type: "markdown",
									content: "Create recommendations playlists",
								},
							],
						},
					],
				},
			],
		};
	}

	async update(
		userUuid: string,
		values: Record<string, any>,
	): Promise<ConfigNode | null> {
		const fields = ["token", "username"] as const;

		for (const key of fields) {
			const value = values[key];

			if (typeof value === "string" && value.trim()) {
				await this.context.setValue(userUuid, key, "string", value.trim());
			} else {
				await this.context.delete(userUuid, key);
			}
		}

		if (typeof values["scrobble_enabled"] == "boolean") {
			await this.context.setValue(
				userUuid,
				"scrobble_enabled",
				"boolean",
				values["scrobble_enabled"],
			);
		}
		if (typeof values["loved_enabled"] == "boolean") {
			await this.context.setValue(
				userUuid,
				"loved_enabled",
				"boolean",
				values["loved_enabled"],
			);
		}
		if (typeof values["recs_enabled"] == "boolean") {
			await this.context.setValue(
				userUuid,
				"recs_enabled",
				"boolean",
				values["recs_enabled"],
			);
		}

		const token = await this.getToken(userUuid);
		const username = await this.getUsername(userUuid);

		if (token && username) {
			this.db.upsertUser(userUuid, username);
		} else {
			this.db.removeUser(userUuid);
		}

		return this.getConfigOptions(userUuid);
	}

	async getToken(userUuid: string): Promise<string | null> {
		return this.context.getValue(userUuid, "token", "string");
	}

	async getUsername(userUuid: string): Promise<string | null> {
		return this.context.getValue(userUuid, "username", "string");
	}

	async isScrobbleEnabled(userUuid: string): Promise<boolean> {
		return (
			(await this.context.getValue(userUuid, "scrobble_enabled", "boolean")) ??
			(await this.context.getValue(userUuid, "scrobble_enabled", "string")) ==
				"true"
		);
	}

	async isLovedEnabled(userUuid: string): Promise<boolean> {
		return (
			(await this.context.getValue(userUuid, "loved_enabled", "boolean")) ??
			(await this.context.getValue(userUuid, "loved_enabled", "string")) ==
				"true"
		);
	}

	async isRecommendationsEnabled(userUuid: string): Promise<boolean> {
		return (
			(await this.context.getValue(userUuid, "recs_enabled", "boolean")) ??
			(await this.context.getValue(userUuid, "recs_enabled", "string")) ==
				"true"
		);
	}
}
