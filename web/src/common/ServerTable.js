// A jQuery DataTable that loads its rows from our API (server-side paging), used by the
// Inventory and Master pages.
//
//   <ServerTable
//     url="http://host:port/inventoryRoutes/boxStock"   POST, DataTables body + filters
//     headers={["Box", "Tags", ...]}
//     columns={[{ data: "box", render: ... }, ...]}       DataTables column definitions
//     filters={{ Stage: "dept" }}                         sent with every request; a change reloads
//     reloadKey={n}                                       change it to reload (after an edit)
//     sortable={["tagsHeld", "name"]}                     column keys the API can sort on
//     onAction={(act, row) => ...}                        <button data-act="..."> inside a cell
//     onData={(json) => ...}                              every response (totals, counts)
//     onError={(message) => ...}
//   />
// The sorted column is sent as SortBy / SortDir.
import React, { useEffect, useRef } from "react";
import $ from "jquery";
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const dash = '<span class="tj-muted">–</span>';
export const mono = (v) => (v === null || v === undefined || v === "" ? dash : `<span class="tj-mono">${esc(v)}</span>`);
export const numCell = (v) => (v === null || v === undefined ? dash : esc(Number(v).toLocaleString("en-IN")));
export const badge = (text, tone) => `<span class="tj-badge ${esc(tone)}">${esc(text)}</span>`;
export const btn = (act, label, icon) => `<button type="button" class="tj-row-btn me-1" data-act="${esc(act)}"><i class="fa ${esc(icon)}"></i> ${esc(label)}</button>`;

export default function ServerTable({
  url, headers, columns, filters = {}, reloadKey = 0, sortable = [], defaultSort,
  onAction, onData, onError, searchPlaceholder = "Search", emptyText = "No records found", pageLength = 25,
  initialSearch = "",
}) {
  const tableRef = useRef(null);
  const dtRef = useRef(null);
  const filtersRef = useRef(filters);
  const cb = useRef({});
  filtersRef.current = filters;
  cb.current = { onAction, onData, onError };
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    $.fn.dataTable.ext.errMode = "none";
    const cols = columns.map((c) => ({ ...c, orderable: sortable.includes(c.data) }));
    const firstSort = defaultSort ? cols.findIndex((c) => c.data === defaultSort[0]) : -1;
    const table = $(tableRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      searchDelay: 500,
      pageLength,
      search: { search: initialSearch || "" },
      ordering: sortable.length > 0,
      order: firstSort >= 0 ? [[firstSort, defaultSort[1] || "desc"]] : [],
      language: { search: "Search:", searchPlaceholder, emptyTable: emptyText, zeroRecords: "No matching records", processing: "Loading..." },
      ajax: {
        url,
        type: "POST",
        contentType: "application/json",
        data: (d) => {
          const o = Array.isArray(d.order) && d.order[0];
          const sortCol = o ? cols[o.column] : null;
          return JSON.stringify({
            ...d,
            ...(sortCol && sortCol.orderable ? { SortBy: sortCol.data, SortDir: o.dir } : {}),
            ...filtersRef.current,
          });
        },
        dataSrc: (json) => (json && Array.isArray(json.data) ? json.data : []),
      },
      columns: cols,
    });
    table.on("xhr.dt", (e, s, json, xhr) => {
      if (json && Array.isArray(json.data)) {
        cb.current.onError?.("");
        cb.current.onData?.(json);
        return;
      }
      cb.current.onError?.(
        xhr && xhr.status === 0
          ? "Could not reach the server. Check that the backend is running."
          : `Could not load the list${xhr?.responseJSON?.error ? `: ${xhr.responseJSON.error}` : xhr?.responseJSON?.message ? `: ${xhr.responseJSON.message}` : "."}`,
      );
    });
    const el = tableRef.current;
    $(el).on("click", "button[data-act]", function () {
      const row = table.row($(this).closest("tr")).data();
      if (row) cb.current.onAction?.($(this).attr("data-act"), row);
    });
    dtRef.current = table;
    return () => {
      $(el).off("click", "button[data-act]");
      table.off("xhr.dt");
      table.destroy();
      dtRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // new filters: back to page 1; reloadKey (after an edit): stay on the same page
  const seen = useRef({ filterKey, reloadKey });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { filterKey, reloadKey };
    if (!dtRef.current) return;
    if (prev.filterKey !== filterKey) dtRef.current.ajax.reload(null, true);
    else if (prev.reloadKey !== reloadKey) dtRef.current.ajax.reload(null, false);
  }, [filterKey, reloadKey]);

  return (
    <div>
      <table ref={tableRef} className="table table-bordered tj-table w-100">
        <thead>
          <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody></tbody>
      </table>
    </div>
  );
}
