import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { API_AUTH, API_URL } from "../config";
import "../App.css";
import { Card, Spin, Alert } from "antd";

const LAO_FONT = "'Noto Sans Lao', sans-serif";

// Analytics query: fixed data items, the user's org unit children, this year.
const ANALYTICS_PARAMS =
  "dimension=dx%3AMxaRNvxqjsU%3BGUyMnT8d5vW" +
  "&dimension=ou%3AUSER_ORGUNIT_CHILDREN" +
  "&showHierarchy=false&hierarchyMeta=false&includeMetadataDetails=true" +
  "&includeNumDen=true&skipRounding=false&completedOnly=false" +
  "&outputIdScheme=UID&filter=pe%3ATHIS_YEAR";

// Verification events (program wkUHtogPKUL, stage clc8JzQ4MBZ); the long-text
// data element jvLkGQLb3mj holds the verification summary.
const EVENT_PROGRAM = "wkUHtogPKUL";
const EVENT_TEXT_DE = "clc8JzQ4MBZ.jvLkGQLb3mj";
const EVENT_PARAMS = {
  dimension: ["pe:THIS_YEAR", "ou:USER_ORGUNIT_CHILDREN", EVENT_TEXT_DE],
  stage: "clc8JzQ4MBZ",
  outputType: "EVENT",
  displayProperty: "NAME",
  paging: false,
};
const COORD_CHANGED_TEXT = "• ມີການປ່ຽນແປງຫຼືເພີ່ມຈຸດພິກັດທີ່ຕັ້ງ (ຖືກອະນຸມັດ)";
const COORD_CHANGED_COL = { id: "__coordChanged", name: "ມີການປ່ຽນແປງຫຼືເພີ່ມຈຸດພິກັດທີ່ຕັ້ງ (ຖືກອະນຸມັດ)" };

// Repeat `dimension=` for each value, as DHIS2 expects.
const serializeParams = (params) =>
  Object.entries(params)
    .flatMap(([k, v]) =>
      (Array.isArray(v) ? v : [v]).map(
        (x) => `${encodeURIComponent(k)}=${encodeURIComponent(x)}`
      )
    )
    .join("&");

// Count events whose long text contains COORD_CHANGED_TEXT, per child org unit.
// Events are recorded on facilities, so each facility's path is looked up to
// find which child org unit (USER_ORGUNIT_CHILDREN) it falls under.
const fetchCoordChangedCounts = async () => {
  const res = await axios.get(`${API_URL}/analytics/events/query/${EVENT_PROGRAM}.json`, {
    auth: API_AUTH,
    params: EVENT_PARAMS,
    paramsSerializer: serializeParams,
  });
  const { headers = [], rows = [], metaData = {} } = res.data;
  const ouIdx = headers.findIndex((h) => h.name === "ou");
  const textIdx = headers.findIndex((h) => h.name === EVENT_TEXT_DE);
  const childIds = new Set(metaData.dimensions?.ou || []);

  const matchedOus = rows
    .filter((r) => (r[textIdx] || "").includes(COORD_CHANGED_TEXT))
    .map((r) => r[ouIdx]);
  if (!matchedOus.length) return {};

  const uniqueOus = [...new Set(matchedOus)];
  const ouRes = await axios.get(`${API_URL}/organisationUnits.json`, {
    auth: API_AUTH,
    params: { filter: `id:in:[${uniqueOus.join(",")}]`, fields: "id,path", paging: false },
  });
  const childOf = {};
  (ouRes.data.organisationUnits || []).forEach(({ id, path }) => {
    childOf[id] = path.split("/").find((p) => childIds.has(p));
  });

  const counts = {};
  matchedOus.forEach((ou) => {
    const child = childOf[ou];
    if (child) counts[child] = (counts[child] || 0) + 1;
  });
  return counts;
};

// DHIS2 Data Visualizer pivot table look.
const BORDER = "1px solid #b2b2b2";
const cellBase = {
  border: BORDER,
  padding: "4px 6px",
  fontSize: 12,
  fontFamily: `Roboto, ${LAO_FONT}`,
  color: "#333",
  whiteSpace: "nowrap",
};
const styles = {
  table: { borderCollapse: "collapse", borderSpacing: 0, margin: 0 },
  colHeader: {
    ...cellBase,
    background: "#dae6f8",
    textAlign: "center",
    whiteSpace: "normal",
    minWidth: 160,
    maxWidth: 220,
  },
  corner: { ...cellBase, background: "#dae6f8" },
  rowHeader: { ...cellBase, background: "#dae6f8", textAlign: "right" },
  value: { ...cellBase, background: "#fff", textAlign: "right" },
  totalHeader: { ...cellBase, background: "#dae6f8", textAlign: "center" },
  totalValue: { ...cellBase, background: "#d8d8d8", textAlign: "right" },
};

const OrgUnitReport = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, coordChanged] = await Promise.all([
        axios.get(`${API_URL}/analytics.json?${ANALYTICS_PARAMS}`, { auth: API_AUTH }),
        fetchCoordChangedCounts(),
      ]);
      setData({ analytics: res.data, coordChanged });
    } catch (err) {
      console.error(err);
      setError(err?.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, []);

  // Pivot analytics rows into: one row per org unit, one column per data item.
  const { dxCols, rows, totals } = useMemo(() => {
    if (!data) return { dxCols: [], rows: [], totals: {} };

    const { analytics, coordChanged } = data;
    const items = analytics.metaData?.items || {};
    const dims = analytics.metaData?.dimensions || {};
    const nameOf = (id) => items[id]?.name || id;

    const idx = Object.fromEntries((analytics.headers || []).map((h, i) => [h.name, i]));
    const values = {};
    (analytics.rows || []).forEach((r) => {
      (values[r[idx.ou]] ||= {})[r[idx.dx]] = r[idx.value];
    });
    Object.entries(coordChanged).forEach(([ou, count]) => {
      (values[ou] ||= {})[COORD_CHANGED_COL.id] = count;
    });

    const dxCols = [
      ...(dims.dx || []).map((id) => ({ id, name: nameOf(id) })),
      COORD_CHANGED_COL,
    ];
    const rows = (dims.ou || [])
      .map((ou) => ({ id: ou, name: nameOf(ou), values: values[ou] || {} }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const totals = Object.fromEntries(
      dxCols.map(({ id }) => [
        id,
        rows.reduce((sum, r) => sum + (Number(r.values[id]) || 0), 0),
      ])
    );

    return { dxCols, rows, totals };
  }, [data]);

  if (loading) {
    return (
      <div
        style={{
          fontFamily: LAO_FONT,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
        }}
      >
        <Spin
          size="large"
          tip={
            <span style={{ fontFamily: LAO_FONT, fontSize: 16 }}>
              ກຳລັງໂຫຼດລາຍງານ...
            </span>
          }
        />
      </div>
    );
  }

  return (
    <div
      style={{
        fontFamily: LAO_FONT,
      }}
    >
      <Card bordered={false} style={{ boxShadow: "none" }} bodyStyle={{ padding: 0 }}>
        {error ? (
          <Alert type="error" showIcon message="ໂຫຼດລາຍງານບໍ່ສຳເລັດ" description={error} />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.corner} />
                  {dxCols.map((c) => (
                    <th key={c.id} style={styles.colHeader}>
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={styles.rowHeader}>{r.name}</td>
                    {dxCols.map((c) => (
                      <td key={c.id} style={styles.value}>
                        {r.values[c.id] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td style={styles.totalHeader}>Total</td>
                  {dxCols.map((c) => (
                    <td key={c.id} style={styles.totalValue}>
                      {totals[c.id].toLocaleString()}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default OrgUnitReport;
