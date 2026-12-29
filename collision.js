(() => {
  'use strict';

  // Build once for the static map. Keep obstacle order for sliding at corners.
  function create(world, radius) {
    const cellSize = world.geo.unitsPerMeter * 24;
    const cell = n => Math.floor(n / cellSize);
    const empty = [];
    const grid = new Map();

    function contains(edges, x, y) {
      let inside = false;
      for (const edge of edges) {
        if ((edge.y > y) !== (edge.endY > y) &&
            x < edge.dx * (y - edge.y) / edge.dy + edge.x) inside = !inside;
      }
      return inside;
    }

    function outline(points) {
      const edges = [];
      const rows = new Map();
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points.at(i - 1);
        const dx = points[i][0] - x, dy = points[i][1] - y;
        const lengthSquared = dx * dx + dy * dy;
        if (!lengthSquared) continue;
        const endY = points[i][1];
        const edge = { x, y, dx, dy, endY, lengthSquared };
        edges.push(edge);
        // Horizontal ray crossings and contacts within one player radius.
        for (let j = cell(Math.min(y, endY) - radius); j <= cell(Math.max(y, endY) + radius); j++) {
          if (!rows.has(j)) rows.set(j, []);
          rows.get(j).push(edge);
        }
      }
      return {
        rows, edges,
        left: Math.min(...xs), top: Math.min(...ys),
        right: Math.max(...xs), bottom: Math.max(...ys),
      };
    }

    const campusBoundary = outline(world.boundary);
    const obstacles = [
      ...world.buildings.filter(building => building.kind !== 'gate' && !building.walkable),
      ...world.areas.filter(area => area.kind === 'water' || area.solid),
    ].flatMap(feature => (feature.collisionParts || [feature.points])
      .map(points => ({ ...outline(points), name: feature.name })));

    function enclosing(shape, x, y, margin) {
      return x >= shape.left - margin && x <= shape.right + margin &&
        y >= shape.top - margin && y <= shape.bottom + margin;
    }

    function closestEdge(shape, x, y, edges = shape.edges) {
      let distance = Infinity;
      let closestX, closestY, closest;
      for (const edge of edges) {
        const t = Math.max(0, Math.min(1, ((x - edge.x) * edge.dx + (y - edge.y) * edge.dy) / edge.lengthSquared));
        const edgeX = edge.x + t * edge.dx, edgeY = edge.y + t * edge.dy;
        const separation = (x - edgeX) ** 2 + (y - edgeY) ** 2;
        if (separation < distance) {
          distance = separation;
          closestX = edgeX;
          closestY = edgeY;
          closest = edge;
        }
      }
      return { x: closestX, y: closestY, distance, edge: closest };
    }

    for (const obstacle of obstacles) {
      for (let j = cell(obstacle.top - radius); j <= cell(obstacle.bottom + radius); j++) {
        if (!grid.has(j)) grid.set(j, new Map());
        const row = grid.get(j);
        for (let i = cell(obstacle.left - radius); i <= cell(obstacle.right + radius); i++) {
          if (!row.has(i)) row.set(i, []);
          row.get(i).push(obstacle);
        }
      }
    }

    function inCampus(x, y) {
      return contains(campusBoundary.rows.get(cell(y)) || empty, x, y);
    }

    function collisionAt(x, y) {
      if (!inCampus(x, y)) return campusBoundary;
      const j = cell(y);
      const nearby = grid.get(j)?.get(cell(x));
      if (!nearby) return null;
      for (const obstacle of nearby) {
        if (!enclosing(obstacle, x, y, radius)) continue;
        const edges = obstacle.rows.get(j) || empty;
        if (contains(edges, x, y) || closestEdge(obstacle, x, y, edges).distance < radius ** 2) return obstacle;
      }
      return null;
    }

    return { collisionAt, inCampus, obstacles, enclosing, closestEdge };
  }

  window.PixelCollision = { create };
})();
