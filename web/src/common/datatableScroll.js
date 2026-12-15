// =====================================================================
// One place that makes every DataTable scroll horizontally WITHOUT
// splitting it into two tables.
//
// DataTables' own `scrollX` option draws the header and the body as two
// separate <table>s and copies column widths from one to the other. On
// these pages (QR images, nowrap text, modals, a collapsible sidebar) the
// copied widths drift, so headers end up over the wrong column.
//
// Instead, every table is left as ONE table (header and rows always share
// the same columns) and is wrapped in a div that scrolls sideways when the
// table is wider than its card. This runs for every DataTable in the app
// via the global `init.dt` event, so individual pages need no extra code.
// =====================================================================
import $ from "jquery";
import "datatables.net-dt/js/dataTables.dataTables";

const WRAP_CLASS = "rm-dt-scroll";

$(document).on("init.dt", (event, settings) => {
  // only handle the table that fired the event (not nested ones)
  if (event.namespace !== "dt") return;

  // tables still using scrollX already have DataTables' own scroller
  if (settings.oScroll && settings.oScroll.sX) return;

  const table = settings.nTable;
  if (!table || $(table).parent().hasClass(WRAP_CLASS)) return;

  $(table).wrap(`<div class="${WRAP_CLASS}"></div>`);
});

// styles for the scroll box (injected once)
if (!document.getElementById("rm-dt-scroll-style")) {
  const style = document.createElement("style");
  style.id = "rm-dt-scroll-style";
  style.textContent = `
    .${WRAP_CLASS} {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      clear: both;
    }
    .${WRAP_CLASS} > table.dataTable {
      margin-top: 6px !important;
      margin-bottom: 6px !important;
    }
  `;
  document.head.appendChild(style);
}
