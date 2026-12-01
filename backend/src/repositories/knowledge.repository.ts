/**
 * Repository kho tri thuc RAG (bang KnowledgeChunks) + cac truy van lay du lieu nguon de chia doan.
 */
import { getPool, sql } from '../config/database';

export interface StoredChunk {
  chunkKey: string;
  contentHash: string;
  model: string | null;
  vector: number[] | null;
}

export interface ChunkRow {
  chunkKey: string;
  sourceType: string;
  sourceId: number | null;
  title: string;
  content: string;
  contentHash: string;
  model: string | null;
  vector: number[] | null;
}

export const knowledgeRepository = {
  async all(): Promise<StoredChunk[]> {
    const pool = await getPool();
    const r = await pool.request().query(`SELECT ChunkKey AS chunkKey, ContentHash AS contentHash, Model AS model, Vector AS vector FROM KnowledgeChunks`);
    return r.recordset.map((x: any) => ({ ...x, contentHash: String(x.contentHash).trim(), vector: x.vector ? (JSON.parse(x.vector) as number[]) : null }));
  },

  async upsert(c: Omit<ChunkRow, 'vector'> & { vector: number[] | null }) {
    const pool = await getPool();
    await pool
      .request()
      .input('key', sql.VarChar(120), c.chunkKey)
      .input('type', sql.VarChar(20), c.sourceType)
      .input('sid', sql.Int, c.sourceId)
      .input('title', sql.NVarChar(300), c.title.slice(0, 300))
      .input('content', sql.NVarChar(sql.MAX), c.content)
      .input('hash', sql.Char(64), c.contentHash)
      .input('model', sql.VarChar(100), c.vector ? c.model : null)
      .input('dims', sql.Int, c.vector ? c.vector.length : null)
      .input('vector', sql.NVarChar(sql.MAX), c.vector ? JSON.stringify(c.vector.map((x) => Math.round(x * 1e6) / 1e6)) : null).query(`
        MERGE KnowledgeChunks AS t USING (SELECT @key AS ChunkKey) AS s ON t.ChunkKey = s.ChunkKey
        WHEN MATCHED THEN UPDATE SET SourceType = @type, SourceId = @sid, Title = @title, Content = @content,
             ContentHash = @hash, Model = @model, Dimensions = @dims, Vector = @vector, UpdatedAt = SYSDATETIME()
        WHEN NOT MATCHED THEN INSERT (ChunkKey, SourceType, SourceId, Title, Content, ContentHash, Model, Dimensions, Vector)
             VALUES (@key, @type, @sid, @title, @content, @hash, @model, @dims, @vector);`);
  },

  async remove(keys: string[]) {
    if (!keys.length) return;
    const pool = await getPool();
    for (let i = 0; i < keys.length; i += 500) {
      const req = pool.request();
      const names = keys.slice(i, i + 500).map((k, j) => {
        req.input(`k${j}`, sql.VarChar(120), k);
        return `@k${j}`;
      });
      await req.query(`DELETE FROM KnowledgeChunks WHERE ChunkKey IN (${names.join(',')})`);
    }
  },

  /* ---------------- Du lieu nguon ---------------- */
  async routes() {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT r.RouteId AS routeId, r.RouteCode AS routeCode, r.RouteName AS routeName, r.Description AS description,
             t.Name AS transportName, r.TransportTypeId AS transportTypeId,
             s1.StationName AS startName, s2.StationName AS endName,
             (SELECT COUNT(*) FROM RouteStations rs WHERE rs.RouteId = r.RouteId) AS stationCount,
             (SELECT CONVERT(VARCHAR(5), MIN(tr.DepartureTime), 108) FROM Trips tr WHERE tr.RouteId = r.RouteId) AS firstDeparture,
             (SELECT CONVERT(VARCHAR(5), MAX(tr.DepartureTime), 108) FROM Trips tr WHERE tr.RouteId = r.RouteId) AS lastDeparture,
             (SELECT COUNT(*) FROM Trips tr WHERE tr.RouteId = r.RouteId) AS tripCount
      FROM Routes r
      JOIN TransportTypes t ON t.TransportTypeId = r.TransportTypeId
      LEFT JOIN Stations s1 ON s1.StationId = r.StartStationId
      LEFT JOIN Stations s2 ON s2.StationId = r.EndStationId
      WHERE r.Status = 'ACTIVE'
      ORDER BY r.TransportTypeId, r.RouteCode`);
    const st = await pool.request().query(`
      SELECT rs.RouteId AS routeId, s.StationName AS name
      FROM RouteStations rs JOIN Stations s ON s.StationId = rs.StationId
      ORDER BY rs.RouteId, rs.StopOrder`);
    const byRoute = new Map<number, string[]>();
    for (const x of st.recordset as { routeId: number; name: string }[]) {
      if (!byRoute.has(x.routeId)) byRoute.set(x.routeId, []);
      byRoute.get(x.routeId)!.push(x.name);
    }
    return (r.recordset as any[]).map((x) => ({ ...x, stations: byRoute.get(x.routeId) ?? [] }));
  },

  async ticketTypes() {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT tt.TicketTypeId AS ticketTypeId, tt.Name AS name, tt.Type AS type, CAST(tt.Price AS FLOAT) AS price,
             tt.DurationMinutes AS durationMinutes, tt.Description AS description, t.Name AS transportName
      FROM TicketTypes tt JOIN TransportTypes t ON t.TransportTypeId = tt.TransportTypeId
      WHERE tt.Status = 'ACTIVE' ORDER BY tt.TransportTypeId, tt.Price`);
    return r.recordset as any[];
  },

  async fareRanges() {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT t.TransportTypeId AS transportTypeId, t.Name AS transportName, COUNT(*) AS rules,
             CAST(MIN(f.Price) AS FLOAT) AS minPrice, CAST(MAX(f.Price) AS FLOAT) AS maxPrice
      FROM FareRules f JOIN TransportTypes t ON t.TransportTypeId = f.TransportTypeId
      GROUP BY t.TransportTypeId, t.Name`);
    return r.recordset as any[];
  },

  async transportTypes() {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT t.TransportTypeId AS transportTypeId, t.Name AS name, t.Description AS description,
             (SELECT COUNT(*) FROM Stations s WHERE s.TransportTypeId = t.TransportTypeId AND s.Status = 'ACTIVE') AS stations,
             (SELECT COUNT(*) FROM Routes r WHERE r.TransportTypeId = t.TransportTypeId AND r.Status = 'ACTIVE') AS routes
      FROM TransportTypes t WHERE t.Status = 'ACTIVE'`);
    return r.recordset as any[];
  },
};
