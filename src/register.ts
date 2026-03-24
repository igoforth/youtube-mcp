/**
 * YouTube MCP — Tool Registration
 *
 * Export this to extend the server with additional tools.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { youtubeChannelsList } from "@igoforth/youtube-api/youtube/channels";
import { youtubeCommentsList, youtubeCommentsInsert } from "@igoforth/youtube-api/youtube/comments";
import { youtubePlaylistsList, youtubePlaylistsInsert } from "@igoforth/youtube-api/youtube/playlists";
import { youtubePlaylistItemsList, youtubePlaylistItemsInsert } from "@igoforth/youtube-api/youtube/playlist-items";
import { youtubeSearchList } from "@igoforth/youtube-api/youtube/search";
import { youtubeThumbnailsSet } from "@igoforth/youtube-api/youtube/thumbnails";
import { youtubeVideoCategoriesList } from "@igoforth/youtube-api/youtube/video-categories";
import {
  youtubeVideosDelete,
  youtubeVideosInsert,
  youtubeVideosList,
  youtubeVideosUpdate,
} from "@igoforth/youtube-api/youtube/videos";
import * as z from "zod";

function formatResponse(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

export function registerTools(
  server: McpServer,
  disabledTools?: Set<string>,
): void {
  const register: typeof server.registerTool = (name, config, handler) => {
    if (disabledTools?.has(name)) {
      console.error(`[mcp] Tool "${name}" is disabled`);
    }
    return server.registerTool(name, config, handler);
  };

  // ─── Videos ────────────────────────────────────────────────────────

  register(
    "list_videos",
    {
      title: "List Videos",
      description:
        "List videos by ID, chart, or authenticated user's ratings. Returns video metadata including snippet, status, and statistics.",
      inputSchema: z.object({
        id: z
          .array(z.string())
          .optional()
          .describe("Video IDs to retrieve"),
        chart: z
          .enum(["mostPopular"])
          .optional()
          .describe("Chart to retrieve (e.g. mostPopular)"),
        myRating: z
          .enum(["like", "dislike"])
          .optional()
          .describe("Filter by authenticated user's rating"),
        maxResults: z
          .number()
          .min(1)
          .max(50)
          .optional()
          .describe("Max results (1-50)"),
        pageToken: z.string().optional().describe("Pagination token"),
        regionCode: z
          .string()
          .optional()
          .describe("ISO 3166-1 alpha-2 region code"),
      }),
    },
    async ({ id, chart, myRating, maxResults, pageToken, regionCode }) => {
      const result = await youtubeVideosList({
        part: ["snippet", "status", "statistics", "contentDetails"],
        ...(id ? { id } : {}),
        ...(chart ? { chart } : {}),
        ...(myRating ? { myRating } : {}),
        ...(maxResults ? { maxResults } : {}),
        ...(pageToken ? { pageToken } : {}),
        ...(regionCode ? { regionCode } : {}),
      });
      return formatResponse(result);
    },
  );

  register(
    "upload_video",
    {
      title: "Upload Video",
      description:
        "Upload a video to YouTube. Provide metadata (title, description, tags, privacy) and the video will be created. Note: actual file upload requires the resumable upload flow.",
      inputSchema: z.object({
        title: z.string().describe("Video title"),
        description: z.string().optional().describe("Video description"),
        tags: z.array(z.string()).optional().describe("Video tags"),
        categoryId: z
          .string()
          .optional()
          .describe("Video category ID (use list_video_categories to find IDs)"),
        privacyStatus: z
          .enum(["public", "private", "unlisted"])
          .default("private")
          .describe("Privacy status"),
        publishAt: z
          .string()
          .optional()
          .describe(
            "Scheduled publish time (ISO 8601). Only works with private privacy status.",
          ),
      }),
    },
    async ({ title, description, tags, categoryId, privacyStatus, publishAt }) => {
      const result = await youtubeVideosInsert(
        {
          snippet: {
            title,
            ...(description ? { description } : {}),
            ...(tags ? { tags } : {}),
            ...(categoryId ? { categoryId } : {}),
          },
          status: {
            privacyStatus,
            ...(publishAt ? { publishAt } : {}),
          },
        },
        { part: ["snippet", "status"] },
      );
      return formatResponse(result);
    },
  );

  register(
    "update_video",
    {
      title: "Update Video",
      description: "Update a video's metadata (title, description, tags, category, privacy).",
      inputSchema: z.object({
        videoId: z.string().describe("Video ID to update"),
        title: z.string().optional().describe("New title"),
        description: z.string().optional().describe("New description"),
        tags: z.array(z.string()).optional().describe("New tags"),
        categoryId: z.string().optional().describe("New category ID"),
        privacyStatus: z
          .enum(["public", "private", "unlisted"])
          .optional()
          .describe("New privacy status"),
        publishAt: z
          .string()
          .optional()
          .describe("Scheduled publish time (ISO 8601)"),
      }),
    },
    async ({ videoId, title, description, tags, categoryId, privacyStatus, publishAt }) => {
      const snippet: Record<string, unknown> = {};
      if (title) snippet["title"] = title;
      if (description) snippet["description"] = description;
      if (tags) snippet["tags"] = tags;
      if (categoryId) snippet["categoryId"] = categoryId;

      const status: Record<string, unknown> = {};
      if (privacyStatus) status["privacyStatus"] = privacyStatus;
      if (publishAt) status["publishAt"] = publishAt;

      const parts: string[] = [];
      if (Object.keys(snippet).length > 0) parts.push("snippet");
      if (Object.keys(status).length > 0) parts.push("status");

      const result = await youtubeVideosUpdate(
        {
          id: videoId,
          ...(Object.keys(snippet).length > 0 ? { snippet } : {}),
          ...(Object.keys(status).length > 0 ? { status } : {}),
        },
        { part: parts },
      );
      return formatResponse(result);
    },
  );

  register(
    "delete_video",
    {
      title: "Delete Video",
      description: "Delete a video from YouTube.",
      inputSchema: z.object({
        videoId: z.string().describe("Video ID to delete"),
      }),
    },
    async ({ videoId }) => {
      await youtubeVideosDelete({ id: videoId });
      return formatResponse({ success: true, deleted: videoId });
    },
  );

  // ─── Channels ──────────────────────────────────────────────────────

  register(
    "list_channels",
    {
      title: "List Channels",
      description:
        "Get channel details. Use 'mine' to get the authenticated user's channel, or provide channel IDs.",
      inputSchema: z.object({
        mine: z
          .boolean()
          .optional()
          .describe("Get the authenticated user's channel"),
        id: z
          .array(z.string())
          .optional()
          .describe("Channel IDs to retrieve"),
        maxResults: z.number().min(1).max(50).optional(),
        pageToken: z.string().optional(),
      }),
    },
    async ({ mine, id, maxResults, pageToken }) => {
      const result = await youtubeChannelsList({
        part: ["snippet", "statistics", "contentDetails", "status"],
        ...(mine ? { mine } : {}),
        ...(id ? { id } : {}),
        ...(maxResults ? { maxResults } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      return formatResponse(result);
    },
  );

  // ─── Search ────────────────────────────────────────────────────────

  register(
    "search",
    {
      title: "Search YouTube",
      description: "Search for videos, channels, or playlists on YouTube.",
      inputSchema: z.object({
        query: z.string().describe("Search query"),
        type: z
          .enum(["video", "channel", "playlist"])
          .optional()
          .describe("Filter by resource type"),
        maxResults: z
          .number()
          .min(1)
          .max(50)
          .default(5)
          .describe("Max results (1-50)"),
        order: z
          .enum(["date", "rating", "relevance", "title", "videoCount", "viewCount"])
          .optional()
          .describe("Sort order"),
        pageToken: z.string().optional(),
        regionCode: z.string().optional().describe("ISO 3166-1 alpha-2 region code"),
        channelId: z
          .string()
          .optional()
          .describe("Restrict search to a specific channel"),
      }),
    },
    async ({ query, type, maxResults, order, pageToken, regionCode, channelId }) => {
      const result = await youtubeSearchList({
        part: ["snippet"],
        q: query,
        ...(type ? { type: [type] } : {}),
        ...(maxResults ? { maxResults } : {}),
        ...(order ? { order } : {}),
        ...(pageToken ? { pageToken } : {}),
        ...(regionCode ? { regionCode } : {}),
        ...(channelId ? { channelId } : {}),
      });
      return formatResponse(result);
    },
  );

  // ─── Playlists ─────────────────────────────────────────────────────

  register(
    "list_playlists",
    {
      title: "List Playlists",
      description: "List playlists for a channel or the authenticated user.",
      inputSchema: z.object({
        mine: z.boolean().optional().describe("Get authenticated user's playlists"),
        channelId: z.string().optional().describe("Channel ID"),
        id: z.array(z.string()).optional().describe("Playlist IDs"),
        maxResults: z.number().min(1).max(50).optional(),
        pageToken: z.string().optional(),
      }),
    },
    async ({ mine, channelId, id, maxResults, pageToken }) => {
      const result = await youtubePlaylistsList({
        part: ["snippet", "status", "contentDetails"],
        ...(mine ? { mine } : {}),
        ...(channelId ? { channelId } : {}),
        ...(id ? { id } : {}),
        ...(maxResults ? { maxResults } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      return formatResponse(result);
    },
  );

  register(
    "create_playlist",
    {
      title: "Create Playlist",
      description: "Create a new YouTube playlist.",
      inputSchema: z.object({
        title: z.string().describe("Playlist title"),
        description: z.string().optional().describe("Playlist description"),
        privacyStatus: z
          .enum(["public", "private", "unlisted"])
          .default("private")
          .describe("Privacy status"),
      }),
    },
    async ({ title, description, privacyStatus }) => {
      const result = await youtubePlaylistsInsert(
        {
          snippet: {
            title,
            ...(description ? { description } : {}),
          },
          status: { privacyStatus },
        },
        { part: ["snippet", "status"] },
      );
      return formatResponse(result);
    },
  );

  // ─── Playlist Items ────────────────────────────────────────────────

  register(
    "list_playlist_items",
    {
      title: "List Playlist Items",
      description: "List videos in a playlist.",
      inputSchema: z.object({
        playlistId: z.string().describe("Playlist ID"),
        maxResults: z.number().min(1).max(50).optional(),
        pageToken: z.string().optional(),
      }),
    },
    async ({ playlistId, maxResults, pageToken }) => {
      const result = await youtubePlaylistItemsList({
        part: ["snippet", "contentDetails", "status"],
        playlistId,
        ...(maxResults ? { maxResults } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      return formatResponse(result);
    },
  );

  register(
    "add_to_playlist",
    {
      title: "Add Video to Playlist",
      description: "Add a video to a playlist.",
      inputSchema: z.object({
        playlistId: z.string().describe("Playlist ID"),
        videoId: z.string().describe("Video ID to add"),
        position: z.number().optional().describe("Position in playlist (0-based)"),
      }),
    },
    async ({ playlistId, videoId, position }) => {
      const result = await youtubePlaylistItemsInsert(
        {
          snippet: {
            playlistId,
            resourceId: {
              kind: "youtube#video",
              videoId,
            },
            ...(position !== undefined ? { position } : {}),
          },
        },
        { part: ["snippet"] },
      );
      return formatResponse(result);
    },
  );

  // ─── Thumbnails ────────────────────────────────────────────────────

  register(
    "set_thumbnail",
    {
      title: "Set Video Thumbnail",
      description:
        "Set a custom thumbnail for a video. Note: the actual image must be uploaded separately via the YouTube upload endpoint.",
      inputSchema: z.object({
        videoId: z.string().describe("Video ID to set thumbnail for"),
      }),
    },
    async ({ videoId }) => {
      const result = await youtubeThumbnailsSet({ videoId });
      return formatResponse(result);
    },
  );

  // ─── Video Categories ──────────────────────────────────────────────

  register(
    "list_video_categories",
    {
      title: "List Video Categories",
      description: "List available video categories for a region.",
      inputSchema: z.object({
        regionCode: z
          .string()
          .default("US")
          .describe("ISO 3166-1 alpha-2 region code"),
      }),
    },
    async ({ regionCode }) => {
      const result = await youtubeVideoCategoriesList({
        part: ["snippet"],
        regionCode,
      });
      return formatResponse(result);
    },
  );

  // ─── Comments ──────────────────────────────────────────────────────

  register(
    "list_comments",
    {
      title: "List Comments",
      description: "List comments on a video or for the authenticated user.",
      inputSchema: z.object({
        parentId: z.string().describe("Comment thread ID or video ID"),
        maxResults: z.number().min(1).max(100).optional(),
        pageToken: z.string().optional(),
      }),
    },
    async ({ parentId, maxResults, pageToken }) => {
      const result = await youtubeCommentsList({
        part: ["snippet"],
        parentId,
        ...(maxResults ? { maxResults } : {}),
        ...(pageToken ? { pageToken } : {}),
      });
      return formatResponse(result);
    },
  );

  register(
    "post_comment",
    {
      title: "Post Comment",
      description: "Post a reply to an existing comment thread.",
      inputSchema: z.object({
        parentId: z.string().describe("Comment thread ID to reply to"),
        text: z.string().describe("Comment text"),
      }),
    },
    async ({ parentId, text }) => {
      const result = await youtubeCommentsInsert(
        {
          snippet: {
            parentId,
            textOriginal: text,
          },
        },
        { part: ["snippet"] },
      );
      return formatResponse(result);
    },
  );
}
