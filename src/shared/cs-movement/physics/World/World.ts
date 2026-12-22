/**
 * @license
 * @unsurf/cs-movement — Counter-Strike style movement physics
 * Copyright 2026 unsurf
 * SPDX-License-Identifier: Apache-2.0
 */
// Modificado para o RIXA: `extra` guarda sólidos móveis (outros jogadores) e `mesh` os triângulos do cenário, testados depois dos brushes.
import type { Vec3 } from '../../math/vec3.ts';
import { boxInBrush, createTraceResult, sweepBounds, traceBox, traceBoxCandidates, traceMore } from '../Collision/Collision.ts';
import type { Brush, LadderVolume, TraceResult } from '../Collision/Collision.types.ts';
import { GRID_MIN_BRUSHES } from '../SpatialGrid/SpatialGrid.config.ts';
import { SpatialGrid } from '../SpatialGrid/SpatialGrid.ts';

/** Cenário em triângulos: recorta um resultado pronto e diz se uma caixa parada encosta em algo. */
export interface MeshClip {
  clip(start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult): void;
  touches(origin: Vec3, mins: Vec3, maxs: Vec3): boolean;
}

export class World {
  mesh: MeshClip | null = null;
  solids: Brush[] = [];
  ladders: LadderVolume[] = [];
  /** Moving solids (other players); never indexed. */
  extra: Brush[] = [];

  private grid: SpatialGrid | null = null;
  private gridBrushCount = -1;
  private readonly bounds = new Float64Array(6);

  /**
   * Drops the broadphase index. It is rebuilt automatically when `solids`
   * changes length; call this after editing an existing brush in place
   * (moving its min/max, or swapping an entry for another brush).
   */
  rebuildIndex(): void {
    this.grid = null;
    this.gridBrushCount = -1;
  }

  private index(): SpatialGrid | null {
    if (this.solids.length < GRID_MIN_BRUSHES) return null;
    if (this.grid === null || this.gridBrushCount !== this.solids.length) {
      this.grid = new SpatialGrid(this.solids);
      this.gridBrushCount = this.solids.length;
    }
    return this.grid;
  }

  /** Pass `out` to reuse a result object instead of allocating one. */
  trace(start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult = createTraceResult()): TraceResult {
    const grid = this.index();
    if (grid !== null) {
      sweepBounds(start, end, mins, maxs, this.bounds);
      if (grid.query(this.bounds)) {
        return this.clipExtra(start, end, mins, maxs, traceBoxCandidates(start, end, mins, maxs, this.solids, grid.ids, grid.count, this.bounds, out));
      }
    }
    return this.clipExtra(start, end, mins, maxs, traceBox(start, end, mins, maxs, this.solids, out));
  }

  private clipExtra(start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3, out: TraceResult): TraceResult {
    if (this.mesh !== null) this.mesh.clip(start, end, mins, maxs, out);
    return this.extra.length === 0 ? out : traceMore(start, end, mins, maxs, this.extra, out);
  }

  /** Can a hull of mins/maxs exist at origin without intersecting the world? */
  isPositionFree(origin: Vec3, mins: Vec3, maxs: Vec3): boolean {
    for (const b of this.extra) if (boxInBrush(origin, mins, maxs, b)) return false;
    if (this.mesh !== null && this.mesh.touches(origin, mins, maxs)) return false;
    const grid = this.index();
    if (grid !== null) {
      sweepBounds(origin, origin, mins, maxs, this.bounds);
      if (grid.query(this.bounds)) {
        for (let i = 0; i < grid.count; i++) {
          if (boxInBrush(origin, mins, maxs, this.solids[grid.ids[i]])) return false;
        }
        return true;
      }
    }
    // Linear fallback: a cheap AABB reject first, as traceBox's broadphase does.
    const loX = origin.x + mins.x, hiX = origin.x + maxs.x;
    const loY = origin.y + mins.y, hiY = origin.y + maxs.y;
    const loZ = origin.z + mins.z, hiZ = origin.z + maxs.z;
    const solids = this.solids;
    for (let i = 0; i < solids.length; i++) {
      const brush = solids[i];
      if (
        brush.min.x > hiX || brush.max.x < loX ||
        brush.min.y > hiY || brush.max.y < loY ||
        brush.min.z > hiZ || brush.max.z < loZ
      ) {
        continue;
      }
      if (boxInBrush(origin, mins, maxs, brush)) return false;
    }
    return true;
  }

  ladderAt(origin: Vec3, mins: Vec3, maxs: Vec3): LadderVolume | null {
    for (const ladder of this.ladders) {
      if (boxInBrush(origin, mins, maxs, ladder)) return ladder;
    }
    return null;
  }
}
