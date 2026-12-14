// Keep existing imports working while terrain has one shared implementation.
import {drakTerrain} from "@game/shared";
export const {CELL_SIZE,CHUNK_CELLS,CHUNK_SIZE,SPAWN_RADIUS,STEP,MAX_HEIGHT,WATER_Y,RIVER_WIDTH,TERRAIN_MESH_STEP,isWater,bankFactor,getHeight,getSmoothHeight,groundHeight,getBiomeValue,getBiome,canWalk,getChunkDecor,getChunkGrass,chunkKey,worldToChunk,TERRAIN_CONFIG,chunkObstacles,villageObstacles}=drakTerrain;
export type Biome=import("@game/shared").drakTerrain.Biome;
export type ChunkDecor=import("@game/shared").drakTerrain.ChunkDecor;
export type GrassBlade=import("@game/shared").drakTerrain.GrassBlade;
