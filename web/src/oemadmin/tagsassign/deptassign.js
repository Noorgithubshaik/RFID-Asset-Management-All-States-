import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import axios from "axios";
import Select from "react-select";

import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "../../assets/libs/jquery/jquery.min.js";
import "../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "../../assets/libs/metismenu/metisMenu.min.js";
import "../../assets/libs/simplebar/simplebar.min.js";
import "../../assets/libs/node-waves/waves.min.js";
import "../../assets/libs/apexcharts/apexcharts.min.js";
import "../../assets/js/pages/dashboard.init.js";

import SideMenu from "../../includes/oemadmin/sidemenu.js";
import { can } from "./../../common/permissions.js";
import TopMenu from "../../includes/oemadmin/topbar.js";
import ImgInfo from "./../../images/info.png";
import SummaryCard from "../../common/SummaryCard.js";

/*
  ASSUMPTIONS TO CONFIRM / ADJUST
  --------------------------------
  1. Route base paths (confirmed from your app.use lines):
       - app.use('/tagBoxRoutes', tagBoxRouter)
       - app.use('/tagsDatasRoutes', tagsDatasRoutes)
     getPaginatedTagBoxes and assignTagBoxesToDept are called under
     /tagBoxRoutes below. getTagsByTagBoxID/:TagBoxID is called under
     /tagsDatasRoutes, since it reads from TagsDatasTable.

  2. assignTagBoxesToDept is a POST (writes data, needs a body).

  3. Row checkboxes are disabled once AssignedDeptStatus is true, since a box
     already assigned shouldn't be re-selected from this listing table.

  4. Total/Active/Inactive counts in the View Tags modal come from a
     separate unfiltered request (getViewTagsStats()), fired only when the
     modal opens for a box, so typing into that modal's search box doesn't
     change the counts.

  5. REVISION (this change, per TL request):
     - Removed the standalone "Filter by Tag Box ID" dropdown entirely.
       Tag Box selection for the "Assign to Department" action now happens
       ONLY via the row checkboxes in the main DataTable below — there is
       no separate multi-select field anymore, and getAllTagBoxIDs is no
       longer called.
     - The main DataTable's own search box (searching: true, ?search=) is
       still the way to narrow down which rows show up; the checkboxes on
       whatever rows are visible are what get assigned.
     - Added a live "N Tag Box(es) selected" summary strip directly above
       the main DataTable, driven off `selectedTagBoxIDs`, so the count
       updates immediately as rows are checked/unchecked, including across
       pages/searches (the ref+state combo already tracked selections
       across DataTable redraws, so this was mostly a UI addition).

  6. REVISION (this change, UI-only, per request):
     - Purely visual reorder: the "Assign to Department" card now renders
       ABOVE the "Select Tag Boxes" card, and the step badges were swapped
       (Department = 1, Tag Boxes = 2) to match the new visual order.
     - No logic changed — state, handlers, DataTable wiring, and the
       assignTagBoxesToDept flow are untouched. Selecting a Department
       first is just a UI suggestion; the actual click-order requirement
       (must have both a selection and a Department before Assign works)
       was already enforced in assignTagBoxesToDept and still is.

  7. REVISION (this change, UI addition, per request):
     - Added summary cards at the very top of the page, fed by a new
       GET /tagBoxRoutes/getTagBoxSummary call, expected to respond with:
         {
           totalTagBoxes, assignedTagBoxes,
           totalTagsCount, assignedTags, activeTags, inactiveTags,
           tagBoxLimit
         }
       (tagBoxLimit comes from the backend's Settings.MaxCount column.)
     - The summary is fetched once on mount and again right after a
       successful assign, so the numbers stay current without needing to
       reload the page.

  8. REVISION (this change, UI redesign, per request — "look professional
     and easy to understand for users"):
     - Replaced the single row of solid-color cards with two labeled
       groups ("TAG BOXES" / "TAGS"), each rendered with a shared
       SummaryCard component: white card, dark number, and a small
       colored icon circle used as a status signal (blue = neutral
       total/limit, green = assigned/active, red = inactive) rather than
       every card being the same flat color. This keeps "how many boxes"
       and "how many tags" visually separate and lets color carry
       meaning instead of just decoration.
     - No data-fetching logic changed — same getTagBoxSummary() call,
       same mount/after-assign refresh timing as note #7.

  9. REVISION (this change, UI-only, per request — horizontal scrolling):
     - The main Tag Box table and the View Tags modal table used
       `responsive: true` + the `dt-responsive` class. That mode hides
       columns that don't fit (so "View Tags" vanished when zoomed in)
       instead of scrolling. Both now use `scrollX: true` +
       `autoWidth: false` + `responsive: false`, with `dt-responsive`
       removed from the table markup.
     - With scrollX, DataTables splits header and body into two tables,
       so a `draw` handler calls `columns.adjust()` to keep them aligned.
     - A small <style> block keeps the horizontal scrollbar visible and
       holds the shared pill style for the "View Tags" button.
     - No data-fetching / assign logic changed.
*/

// -----------------------------
// Shared summary card — used for both the "TAG BOXES" and "TAGS" groups
// below. Centralizing the markup here (instead of six inline style
// blocks) keeps every card visually consistent and makes future tweaks
// (spacing, colors, icon size) a one-place change.
// -----------------------------
// summary cards: shared component in src/common/SummaryCard.js

function OEMTagBoxAssignDept() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  const [date, setDate] = useState("");

  // Department select
  const [deptID, setDeptID] = useState("");
  const [deptName, setDeptName] = useState("");
  const [optionsRM, setOptionsRM] = useState([]);
  const [loadingRM, setLoadingRM] = useState(false);

  // Summary cards — Tag Boxes group (Total / Assigned / Limit) and
  // Tags group (Total / Assigned / Active / Inactive).
  const [tagBoxSummary, setTagBoxSummary] = useState({
    totalTagBoxes: 0,
    assignedTagBoxes: 0,
    totalTagsCount: 0,
    assignedTags: 0,
    activeTags: 0,
    inactiveTags: 0,
    tagBoxLimit: 0,
  });

  // Row selection (checkboxes) for the "assign to dept" action.
  // This is now the ONLY source of which Tag Boxes get assigned.
  const [selectedTagBoxIDs, setSelectedTagBoxIDs] = useState([]);
  const selectedTagBoxIDsRef = useRef([]);
  useEffect(() => {
    selectedTagBoxIDsRef.current = selectedTagBoxIDs;
  }, [selectedTagBoxIDs]);

  // Full row snapshot (TagBoxCode / TagsCount / AssignedDeptStatus) for
  // every currently-selected Tag Box, keyed by TagBoxCode. Captured off the
  // DataTable row at the moment its checkbox is ticked (see the checkbox
  // change delegate below), so the "Selected Tag Boxes" preview table can
  // show Count/Status without a second network call — it just reads this.
  const [selectedRowsMap, setSelectedRowsMap] = useState({});

  // Errors
  const [errTagBox, setErrTagBox] = useState("");
  const [errDept, setErrDept] = useState("");

  // Success modal
  const [modalState, setModalState] = useState(false);
  const [assignedCount, setAssignedCount] = useState(0);
  const [assignedBoxCount, setAssignedBoxCount] = useState(0);
  // Snapshot of the Department that was just assigned, used only for the
  // success modal text below — kept separate from deptID/deptName so those
  // two can be cleared out of the actual select field right away.
  const [assignedDeptID, setAssignedDeptID] = useState("");
  const [assignedDeptName, setAssignedDeptName] = useState("");

  // View Tags modal
  const [viewTagsOpen, setViewTagsOpen] = useState(false);
  const [viewTagsBoxID, setViewTagsBoxID] = useState("");
  const [viewTagsTotalRecords, setViewTagsTotalRecords] = useState(0);
  const [viewTagsActiveCount, setViewTagsActiveCount] = useState(0);
  const [viewTagsInactiveCount, setViewTagsInactiveCount] = useState(0);
  const viewTagsTableElRef = useRef(null);
  const viewTagsDataTableRef = useRef(null);

  const deptSelectRef = useRef();
  const tableElRef = useRef(null);
  const dataTableRef = useRef(null);

  // Second, client-side (non-ajax) DataTable instance for the "Selected
  // Tag Boxes" preview below the main table. Built purely from
  // selectedTagBoxIDs/selectedRowsMap — no server call — so it renders
  // with the exact same DataTables markup/classes as the main table
  // (which is what actually carries the dark header styling from the
  // theme; a hand-built <table> never picks that up).
  const selectedTableElRef = useRef(null);
  const selectedDataTableRef = useRef(null);

  // -----------------------------
  // Clock
  // -----------------------------
  useEffect(() => {
    setDate(format(new Date(), DAY_DATE_FORMAT));
    const interval = setInterval(() => {
      setDate(format(new Date(), DAY_DATE_FORMAT));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // -----------------------------
  // Initial data
  // -----------------------------
  useEffect(() => {
    getDepartmentTable();
    getTagBoxSummary();
  }, []);

  const getDepartmentTable = async () => {
    try {
      setLoadingRM(true);
      // only Enabled departments can get tag boxes (Departments page > Enable / Disable)
      let response;
      try {
        response = await axios.get(`http://${API_HOST}:${API_PORT}/deptRoutes/getAllDepartments`, {
          params: { activeOnly: 1 },
          skipErrorLog: true,
        });
      } catch (e) {
        // server without the new departments API yet: the old list
        response = await axios.get(`http://${API_HOST}:${API_PORT}/tcsDeptRoutes/getAllTCSDepartments`);
      }
      const list = (Array.isArray(response.data) ? response.data : []).filter(
        (item) => String(item.status ?? "1") !== "0",
      );
      const arr = list.map((item) => ({
        label: item.DeptID + " - " + item.DeptName,
        value: String(item.DeptID),
        deptID: String(item.DeptID),
        deptName: item.DeptName,
      }));
      setOptionsRM(arr);
    } catch (e) {
      console.log(e);
    } finally {
      setLoadingRM(false);
    }
  };

  // -----------------------------
  // Summary cards — Tag Boxes (Total / Assigned / Limit) and Tags
  // (Total / Assigned / Active / Inactive).
  //
  // Hits GET /tagBoxRoutes/getTagBoxSummary, expected to return:
  //   {
  //     totalTagBoxes, assignedTagBoxes,
  //     totalTagsCount, assignedTags, activeTags, inactiveTags,
  //     tagBoxLimit
  //   }
  // -----------------------------
  const getTagBoxSummary = async () => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagBoxSummary`,
      );
      const payload = response.data || {};
      setTagBoxSummary({
        totalTagBoxes: payload.totalTagBoxes ?? 0,
        assignedTagBoxes: payload.assignedTagBoxes ?? 0,
        totalTagsCount: payload.totalTagsCount ?? 0,
        assignedTags: payload.assignedTags ?? 0,
        activeTags: payload.activeTags ?? 0,
        inactiveTags: payload.inactiveTags ?? 0,
        tagBoxLimit: payload.tagBoxLimit ?? 0,
      });
    } catch (e) {
      console.log(e);
    }
  };

  // -----------------------------
  // Main DataTable — getPaginatedTagBoxes
  // -----------------------------
  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";

    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      paging: true,
      scrollX: false, // horizontal scrollbar when the table is wider than the card
      responsive: false, // responsive mode hides columns instead of scrolling
      pageLength: 10,
      ajax: function (data, callback) {
        const search = data.search?.value || "";

        const limit = data.length > 0 ? data.length : 10000;
        const page = Math.floor(data.start / limit) + 1;

        const params = { page, limit };
        if (search) {
          params.search = search;
        }

        axios
          .get(
            `http://${API_HOST}:${API_PORT}/tagBoxRoutes/getPaginatedTagBoxes`,
            { params },
          )
          .then((response) => {
            const payload = response.data || {};
            const rows = Array.isArray(payload.data) ? payload.data : [];
            const total = payload.pagination?.totalRecords ?? rows.length;

            callback({
              draw: data.draw,
              recordsTotal: total,
              recordsFiltered: total,
              data: rows,
            });
          })
          .catch((error) => {
            console.error("Error loading paginated Tag Boxes:", error);
            callback({
              draw: data.draw,
              recordsTotal: 0,
              recordsFiltered: 0,
              data: [],
            });
          });
      },
      columns: [
        // Selection checkbox
        {
          data: "TagBoxCode",
          orderable: false,
          searchable: false,
          render: function (data, type, row) {
            if (!data) return "";

            const checked = selectedTagBoxIDsRef.current.includes(String(data))
              ? "checked"
              : "";
            const disabled =
              String(row.AssignedDeptStatus) === "1" ? "disabled" : "";

            return `
              <div style="text-align:center">
                <input
                  type="checkbox"
                  class="form-check-input tagbox-select-box"
                  data-boxid="${data}"
                  ${checked}
                  ${disabled}
                />
              </div>
            `;
          },
        },

        {
          data: null,
          orderable: false,
          searchable: false,
          render: function (data, type, row, meta) {
            return meta.row + meta.settings._iDisplayStart + 1;
          },
        },

        { data: "TagBoxCode", defaultContent: "" },
        { data: "TagsCount", defaultContent: "0" },

        {
          data: "TagBoxedDate",
          defaultContent: "",
          render: (d) => (d ? new Date(d).toLocaleString() : ""),
        },

        {
          data: "DepartmentID",
          defaultContent: '<span class="text-muted">Unassigned</span>',
        },

        {
          data: "AssinedDeptDate",
          defaultContent: "",
          render: (d) => (d ? new Date(d).toLocaleString() : ""),
        },

        {
          data: "AssignedDeptStatus",
          orderable: false,
          searchable: false,
          render: (d) =>
            String(d) === "1"
              ? '<span class="badge bg-success">Assigned</span>'
              : '<span class="badge bg-warning">Pending</span>',
        },

        // View Tags action
        {
          data: "TagBoxCode",
          orderable: false,
          searchable: false,
          render: function (data) {
            if (!data || !can("AssignDept", "view")) return "";
            return `
              <div style="text-align:center">
                <button
                  type="button"
                  class="view-tags-pill view-tags-btn"
                  data-boxid="${data}"
                >
                  <i class="fa fa-eye"></i> View Tags
                </button>
              </div>
            `;
          },
        },
      ],
    });

    // Re-apply checked state on redraw, and realign header/body columns
    // (scrollX splits them into two separate tables).
    $table.on("draw", function () {
      selectedTagBoxIDsRef.current.forEach((boxID) => {
        $(`.tagbox-select-box[data-boxid="${boxID}"]`).prop("checked", true);
      });
      $table.columns.adjust();
    });

    // Re-sync header/body widths when the window is resized or zoomed, and
    // once more after the page layout (sidebar, fonts) has settled.
    const adjustCols = () => {
      try {
        $table.columns.adjust();
      } catch (e) {
        // table already destroyed
      }
    };
    $(window).on("resize", adjustCols);
    const settleTimer = setTimeout(adjustCols, 300);

    dataTableRef.current = $table;
    return () => {
      clearTimeout(settleTimer);
      $(window).off("resize", adjustCols);
      $table.off("draw");
      $table.destroy();
    };
  }, []);

  // Checkbox change delegate — this is now the ONLY place selectedTagBoxIDs
  // gets populated (no more dropdown-driven filter to keep in sync with).
  useEffect(() => {
    $(document).on("change", ".tagbox-select-box", function () {
      const boxID = String($(this).data("boxid"));
      const checked = $(this).is(":checked");

      // Pull the full row (TagsCount, AssignedDeptStatus, etc.) straight
      // from the DataTable API for whichever <tr> this checkbox lives in,
      // so the preview table below has Count/Status without re-fetching.
      let rowData = null;
      if (dataTableRef.current) {
        try {
          rowData = dataTableRef.current.row($(this).closest("tr")).data();
        } catch (e) {
          rowData = null;
        }
      }

      setSelectedTagBoxIDs((prev) => {
        if (checked) {
          return prev.includes(boxID) ? prev : [...prev, boxID];
        }
        return prev.filter((id) => id !== boxID);
      });

      setSelectedRowsMap((prev) => {
        const updated = { ...prev };
        if (checked) {
          updated[boxID] = {
            TagBoxCode: rowData?.TagBoxCode ?? boxID,
            TagsCount: rowData?.TagsCount ?? "-",
            AssignedDeptStatus: rowData?.AssignedDeptStatus ?? "0",
          };
        } else {
          delete updated[boxID];
        }
        return updated;
      });
    });

    $(document).on("click", ".view-tags-btn", function () {
      const boxID = String($(this).data("boxid"));
      openViewTags(boxID);
    });

    return () => {
      $(document).off("change", ".tagbox-select-box");
      $(document).off("click", ".view-tags-btn");
    };
  }, []);

  const getDeptValue = (selectedOption) => {
    const newValue = selectedOption ? String(selectedOption.value) : "";
    const newName = selectedOption ? selectedOption.deptName : "";
    setDeptID(newValue);
    setDeptName(newName);
  };

  // -----------------------------
  // Selected Tag Boxes preview DataTable
  //
  // Rebuilt (destroy + re-init) any time the selection changes. This is
  // an in-memory, non-serverSide DataTable — `data` is just the current
  // selectedTagBoxIDs mapped through selectedRowsMap — so there's no
  // ajax call here at all. Doing it as a real DataTable instance (rather
  // than a plain <table>) is what makes the header pick up the same dark
  // styling as the main table, since that styling is scoped to the
  // markup DataTables itself generates.
  // -----------------------------
  useEffect(() => {
    if (selectedTagBoxIDs.length === 0) {
      return;
    }

    const rows = selectedTagBoxIDs.map((boxID, idx) => {
      const row = selectedRowsMap[boxID] || {};
      return {
        sino: idx + 1,
        TagBoxCode: row.TagBoxCode ?? boxID,
        TagsCount: row.TagsCount ?? "-",
        AssignedDeptStatus: row.AssignedDeptStatus ?? "0",
      };
    });

    $.fn.dataTable.ext.errMode = "console";

    const $selectedTable = $(selectedTableElRef.current).DataTable({
      destroy: true,
      data: rows,
      paging: false,
      searching: false,
      info: false,
      ordering: false,
      responsive: true,
      columns: [
        { data: "sino" },
        { data: "TagBoxCode" },
        { data: "TagsCount" },
        {
          data: "AssignedDeptStatus",
          render: (d) =>
            String(d) === "1"
              ? '<span class="badge bg-success">Assigned</span>'
              : '<span class="badge bg-warning">Pending</span>',
        },
      ],
    });

    selectedDataTableRef.current = $selectedTable;

    return () => {
      $selectedTable.destroy();
      selectedDataTableRef.current = null;
    };
  }, [selectedTagBoxIDs, selectedRowsMap]);

  // -----------------------------
  // Fixed stats (Total / Active / Inactive) for the box being viewed.
  //
  // These must NOT change when the user types into the DataTable's
  // search box below — they represent the whole box, not the current
  // search/page. So this is a separate, unfiltered request (no
  // `search` param, a large `limit`) that only runs when the modal
  // opens for a (possibly new) box — never inside the DataTable's
  // ajax/search callback.
  // -----------------------------
  const getViewTagsStats = async (boxID) => {
    try {
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagsByTagBoxID/${boxID}`,
        { params: { page: 1, limit: 100000 } }, // no `search` param on purpose
      );

      const payload = response.data || {};
      const rows = Array.isArray(payload.data) ? payload.data : [];
      const total = payload.pagination?.totalRecords ?? rows.length;

      setViewTagsTotalRecords(total);
      setViewTagsActiveCount(
        rows.filter((row) => Number(row.Status) === 1).length,
      );
      setViewTagsInactiveCount(
        rows.filter((row) => Number(row.Status) !== 1).length,
      );
    } catch (error) {
      // Backend returns 404 (not just an empty array) when a box has
      // no tags at all — treat that the same as zero counts.
      console.error("Error loading Tag Box stats:", error);
      setViewTagsTotalRecords(0);
      setViewTagsActiveCount(0);
      setViewTagsInactiveCount(0);
    }
  };

  useEffect(() => {
    if (!viewTagsOpen || !viewTagsBoxID) return;
    getViewTagsStats(viewTagsBoxID);
  }, [viewTagsOpen, viewTagsBoxID]);

  // -----------------------------
  // View Tags modal DataTable — getTagsByTagBoxID/:TagBoxID
  // Same serverSide/ajax pattern as the main getPaginatedTagBoxes table
  // above, but with searching enabled (the backend supports ?search=).
  // Re-initialized every time the modal opens for a (possibly new) box,
  // and destroyed when it closes — the <table> only exists in the DOM
  // while the Modal is shown.
  //
  // NOTE: this ajax callback only feeds the *table rows* now. It no
  // longer sets viewTagsTotalRecords/ActiveCount/InactiveCount — those
  // come from getViewTagsStats() above and stay fixed while the user
  // searches/paginates this table.
  // -----------------------------
  useEffect(() => {
    if (!viewTagsOpen || !viewTagsBoxID) return;

    $.fn.dataTable.ext.errMode = "console";

    const $viewTable = $(viewTagsTableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      paging: true,
      scrollX: false, // horizontal scrollbar if the modal gets narrow / zoomed in
      responsive: false,
      pageLength: 10,
      ajax: function (data, callback) {
        const limit = data.length > 0 ? data.length : 10000;
        const page = Math.floor(data.start / limit) + 1;
        const search = data.search?.value || "";

        const params = { page, limit };
        if (search) {
          params.search = search;
        }

        axios
          .get(
            `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagsByTagBoxID/${viewTagsBoxID}`,
            { params },
          )
          .then((response) => {
            const payload = response.data || {};
            const rows = Array.isArray(payload.data) ? payload.data : [];
            const total = payload.pagination?.totalRecords ?? rows.length;

            callback({
              draw: data.draw,
              recordsTotal: total,
              recordsFiltered: total,
              data: rows,
            });
          })
          .catch((error) => {
            // The backend returns 404 (not just an empty array) when a
            // page/search has no matches — treat that the same as an
            // empty result instead of leaving the table stuck loading.
            console.error("Error loading tags for Tag Box:", error);
            callback({
              draw: data.draw,
              recordsTotal: 0,
              recordsFiltered: 0,
              data: [],
            });
          });
      },
      columns: [
        {
          data: null,
          orderable: false,
          searchable: false,
          render: function (data, type, row, meta) {
            return meta.row + meta.settings._iDisplayStart + 1;
          },
        },
        { data: "UniqueSerialNo", defaultContent: "" },
        { data: "InternalID1", defaultContent: "" },
        { data: "DeviceID", defaultContent: "" },
        {
          data: "Status",
          orderable: false,
          render: (d) => (Number(d) === 1 ? "Active" : "Inactive"),
        },
      ],
    });

    // Realign header/body columns after every redraw (scrollX splits them).
    $viewTable.on("draw", function () {
      $viewTable.columns.adjust();
    });

    viewTagsDataTableRef.current = $viewTable;

    return () => {
      $viewTable.off("draw");
      $viewTable.destroy();
      viewTagsDataTableRef.current = null;
    };
  }, [viewTagsOpen, viewTagsBoxID]);

  const openViewTags = (boxID) => {
    setViewTagsBoxID(boxID);
    setViewTagsOpen(true);
  };

  const closeViewTags = () => {
    setViewTagsOpen(false);
    setViewTagsBoxID("");
  };

  // -----------------------------
  // Assign selected Tag Boxes to Department
  // -----------------------------
  const assignTagBoxesToDept = async () => {
    try {
      if (selectedTagBoxIDs.length === 0) {
        setErrTagBox("Select at least one Tag Box from the table below");
        return;
      }

      if (!deptID) {
        setErrDept("Select the Department");
        deptSelectRef.current?.focus();
        return;
      }

      setErrTagBox("");
      setErrDept("");

      // Backend route is registered as router.post(...), so this must
      // be a POST — GET requests silently drop the request body in the
      // browser, which is why TagBoxIDList/DepartmentID never reached
      // req.body before.
      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/tagBoxRoutes/assignTagBoxesToDept`,
        {
          TagBoxCodeList: selectedTagBoxIDs,
          DepartmentID: deptID,
        },
      );

      if (response.data.success) {
        // Snapshot what we just assigned for the success modal text, since
        // the selection fields themselves get cleared right below.
        setAssignedCount(
          response.data.data?.TagsAssignedCount ?? selectedTagBoxIDs.length,
        );
        setAssignedBoxCount(selectedTagBoxIDs.length);
        setAssignedDeptID(deptID);
        setAssignedDeptName(deptName);

        // Clear the row checkboxes / selection.
        setSelectedTagBoxIDs([]);
        selectedTagBoxIDsRef.current = [];
        setSelectedRowsMap({});

        // Clear the Department field so the next assignment starts fresh.
        setDeptID("");
        setDeptName("");

        setModalState("modal-success");

        // Refresh the main table so assigned rows show their new
        // Department/status and their checkboxes become disabled.
        if (dataTableRef.current) {
          dataTableRef.current.ajax.reload(null, false);
        }

        // Refresh the top summary cards too, so counts stay current.
        getTagBoxSummary();
      } else {
        console.error(response.data);
        setErrTagBox(response.data.message || "Failed to assign Tag Boxes");
      }
    } catch (error) {
      console.error("Error assigning Tag Boxes to Department:", error);
      setErrTagBox(
        error.response?.data?.message ||
          "Failed to assign Tag Boxes to Department",
      );
    }
  };

  const handleCloseSuccess = () => {
    setModalState("close");
    // deptID/deptName were already cleared right after the assign
    // succeeded (see assignTagBoxesToDept), so there's nothing left to
    // reset here — just close the modal.
  };

  // -----------------------------
  // Summary card definitions — grouped into "Tag Boxes" and "Tags" so
  // the two categories don't blur into one undifferentiated strip of
  // numbers. Color carries meaning: blue = neutral total/limit,
  // green = assigned/active, red = inactive.
  // -----------------------------
  const tagBoxCards = [
    {
      key: "totalTagBoxes",
      label: "Total Tag Boxes",
      value: tagBoxSummary.totalTagBoxes,
      icon: "fa-box",
      accent: "#4a63d3",
    },
    {
      key: "assignedTagBoxes",
      label: "Assigned Tag Boxes To Dept",
      value: tagBoxSummary.assignedTagBoxes,
      icon: "fa-box-open",
      accent: "#2eb85c",
    },
    {
      key: "tagBoxLimit",
      label: "Max Tags Per Boxes",
      value: tagBoxSummary.tagBoxLimit,
      icon: "fa-layer-group",
      accent: "#4a63d3",
    },
  ];

  const tagCards = [
    {
      key: "totalTagsCount",
      label: "Total RFID Tags",
      value: tagBoxSummary.totalTagsCount,
      icon: "fa-tags",
      accent: "#4a63d3",
    },
    {
      key: "assignedTags",
      label: "Assigned RFID Tags",
      value: tagBoxSummary.assignedTags,
      icon: "fa-tag",
      accent: "#2eb85c",
    },
    {
      key: "activeTags",
      label: "Active RFID Tags",
      value: tagBoxSummary.activeTags,
      icon: "fa-check-circle",
      accent: "#2eb85c",
    },
    {
      key: "inactiveTags",
      label: "Inactive RFID Tags",
      value: tagBoxSummary.inactiveTags,
      icon: "fa-times-circle",
      accent: "#dc3545",
    },
  ];

  return (
    <div>
      {/* Scroll + View Tags pill styling */}
      <style>{`
        /* Always show the horizontal scrollbar when a table is wider than its card */
        .dataTables_wrapper .dataTables_scrollBody {
          overflow-x: auto !important;
        }

        /* Make the split header table and body table span the same width,
           so the dark header bar always lines up with the rows below it */
        .dataTables_wrapper .dataTables_scrollHead,
        .dataTables_wrapper .dataTables_scrollHeadInner,
        .dataTables_wrapper .dataTables_scrollHeadInner > table,
        .dataTables_wrapper .dataTables_scrollBody > table {
          width: 100% !important;
        }

        /* View Tags button — blue pill with eye icon, bold white text */
        .view-tags-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background-color: #4a90e2;
          color: #ffffff;
          border: none;
          border-radius: 50px;
          padding: 8px 20px;
          font-size: 14px;
          font-weight: 700;
          line-height: 1.2;
          white-space: nowrap;
          cursor: pointer;
        }
        .view-tags-pill:hover,
        .view-tags-pill:focus {
          background-color: #3a7fd0;
          color: #ffffff;
          box-shadow: none;
        }
      `}</style>

      {/* Assign success modal */}
      <Modal animation={false} show={modalState === "modal-success"}>
        <Modal.Header>
          <Modal.Title>
            <img src={ImgInfo} style={{ height: "40px" }} alt="Info Logo" />{" "}
            Message Box
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="centerText">
            <b>{assignedCount}</b> tag(s) across <b>{assignedBoxCount}</b> Tag
            Box(es) assigned successfully to <b>{assignedDeptID}</b> -{" "}
            <b>{assignedDeptName}</b>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={handleCloseSuccess} autoFocus>
            <i className="fa fa-thumbs-up"></i> Ok
          </Button>
        </Modal.Footer>
      </Modal>

      {/* View Tags modal */}
      <Modal
        animation={false}
        show={viewTagsOpen}
        onHide={closeViewTags}
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title>Tags in Tag Box {viewTagsBoxID}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="row mb-3 text-center">
            <div className="col-4">
              <div className="border rounded p-2">
                <div className="text-muted" style={{ fontSize: "12px" }}>
                  Total Tags
                </div>
                <div style={{ fontSize: "20px", fontWeight: "bold" }}>
                  {viewTagsTotalRecords}
                </div>
              </div>
            </div>
            <div className="col-4">
              <div className="border rounded p-2">
                <div className="text-muted" style={{ fontSize: "12px" }}>
                  Active
                </div>
                <div
                  style={{
                    fontSize: "20px",
                    fontWeight: "bold",
                    color: "#28a745",
                  }}
                >
                  {viewTagsActiveCount}
                </div>
              </div>
            </div>
            <div className="col-4">
              <div className="border rounded p-2">
                <div className="text-muted" style={{ fontSize: "12px" }}>
                  Inactive
                </div>
                <div
                  style={{
                    fontSize: "20px",
                    fontWeight: "bold",
                    color: "#dc3545",
                  }}
                >
                  {viewTagsInactiveCount}
                </div>
              </div>
            </div>
          </div>

          <table
            ref={viewTagsTableElRef}
            id="view-tags-datatable"
            className="table table-bordered nowrap"
          >
            <thead>
              <tr>
                <th>#</th>
                <th>Unique Serial No</th>
                <th>RFID</th>
                <th>Device ID</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={closeViewTags}>Close</Button>
        </Modal.Footer>
      </Modal>

      <Helmet>
        <title>Assign Tag Boxes to Department</title>
      </Helmet>

      <div id="layout-wrapper">
        <header id="page-topbar">
          <TopMenu></TopMenu>
        </header>

        <SideMenu></SideMenu>

        <div className="main-content">
          <div className="page-content">
            <div className="container-fluid">
              <div className="row">
                <div className="col-12">
                  <div className="page-title-box d-sm-flex align-items-center justify-content-between">
                    <h4 className="mb-sm-0 font-size-18">{date}</h4>
                    <div className="page-title-right">
                      <ol className="breadcrumb m-0">
                        <li className="breadcrumb-item">
                          <a href="">Tag Boxes</a>
                        </li>
                        <li className="breadcrumb-item active">
                          Department assign
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* Summary cards — grouped "TAG BOXES" / "TAGS" sections,
                  placed at the very top of the page, above the "Assign
                  to Department" heading bar. See note #8 at the top of
                  this file for the reasoning behind the grouped/white
                  card redesign. */}
              <div className="row mb-3">
                <div className="col-12">
                  <div
                    className="text-muted mb-2"
                    style={{ fontSize: "13px", fontWeight: 600 }}
                  >
                    RFID TAG BOXES
                  </div>
                  <div
                    className="d-flex flex-wrap mb-3"
                    style={{ gap: "16px" }}
                  >
                    {tagBoxCards.map((card) => (
                      <SummaryCard key={card.key} {...card} />
                    ))}
                  </div>

                  <div
                    className="text-muted mb-2"
                    style={{ fontSize: "13px", fontWeight: 600 }}
                  >
                    RFID TAGS
                  </div>
                  <div className="d-flex flex-wrap" style={{ gap: "16px" }}>
                    {tagCards.map((card) => (
                      <SummaryCard key={card.key} {...card} />
                    ))}
                  </div>
                </div>
              </div>

              {/* Page-level heading (UI order only) — styled as a dark
                  navy bar to match the main DataTable's header color, no
                  step badge. NOTE: this uses a `#2a3042`/white inline
                  style as a stand-in for the theme's dark table-header
                  color — swap that hex for the theme's actual header
                  color/class if it differs once you check it against the
                  table headers live. */}
              <div className="row">
                <div className="col-12">
                  <div
                    className="mb-3 rounded"
                    style={{
                      backgroundColor: "#2a3042",
                      color: "#fff",
                      padding: "12px 20px",
                    }}
                  >
                    <h4 className="mb-0" style={{ color: "#fff" }}>
                      Assign to Department
                    </h4>
                  </div>
                </div>
              </div>

              {/* Department card — select a Department, then Assign.
                  The Assign button is centered in the card (no logic
                  change, just d-flex justify-content-center on its
                  wrapper). Added a plain "Department" card-title so the
                  section still reads as its own heading now that the
                  step badge/number is gone. */}
              <div className="row">
                <div className="col-12 col-lg-6">
                  <div className="card">
                    <div className="card-body">
                      <h5 className="card-title mb-3">Department</h5>
                      <div className="row mb-4">
                        <div className="input-group">
                          <div className="input-group-text">
                            <i className="fa fa-building"></i>
                          </div>
                          <Select
                            ref={deptSelectRef}
                            isLoading={loadingRM}
                            className="form-control p-0"
                            classNamePrefix="select"
                            options={optionsRM}
                            value={
                              optionsRM.find(
                                (item) => String(item.value) === String(deptID),
                              ) || null
                            }
                            onChange={getDeptValue}
                            placeholder={
                              loadingRM
                                ? "Loading Department..."
                                : "Select a Department"
                            }
                            // draw the list on top of the page (not inside the card),
                            // so the card's overflow can't cut it off
                            menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                            menuPosition="fixed"
                            menuPlacement="auto"
                            styles={{
                              menuPortal: (base) => ({ ...base, zIndex: 2000 }),
                              menu: (base) => ({ ...base, zIndex: 2000 }),
                            }}
                          />
                        </div>
                        <small className="form-text errorText">{errDept}</small>
                      </div>

                      <div className="row">
                        <div className="col-12 d-flex justify-content-center">
                          {can("AssignDept", "add") ? (
                            <button
                              onClick={assignTagBoxesToDept}
                              type="button"
                              className="btn btn-primary w-md"
                            >
                              Assign{" "}
                              {selectedTagBoxIDs.length > 0
                                ? `(${selectedTagBoxIDs.length})`
                                : ""}
                            </button>
                          ) : (
                            <small className="text-muted"></small>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Selection summary sentence — sits below the Department
                  card, above the Tag Box table card. */}
              <div className="row mb-3">
                <div className="col-12">
                  {selectedTagBoxIDs.length > 0 ? (
                    <div className="alert alert-info py-2 mb-0 d-flex align-items-center justify-content-between flex-wrap">
                      <span>
                        <strong>
                          <b>{selectedTagBoxIDs.length}</b> Tag Box(es)
                          selected: {selectedTagBoxIDs.join(", ")}
                        </strong>
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary mt-1 mt-sm-0"
                        onClick={() => {
                          setSelectedTagBoxIDs([]);
                          selectedTagBoxIDsRef.current = [];
                          setSelectedRowsMap({});
                          if (dataTableRef.current) {
                            dataTableRef.current.ajax.reload(null, false);
                          }
                        }}
                      >
                        Clear selection
                      </button>
                    </div>
                  ) : (
                    <div className="alert alert-secondary py-2 mb-0">
                      <strong>
                        No Tag Boxes selected yet — check the boxes below to get
                        started.
                      </strong>
                    </div>
                  )}
                  <small className="form-text errorText">{errTagBox}</small>
                </div>
              </div>

              {/* Tag Box table card — separate card again, as it was
                  originally, just without its own heading now that the
                  page-level heading above covers the whole flow. */}
              <div className="row">
                <div className="col-12">
                  <div className="card">
                    <div className="card-body">
                      <p className="text-muted mb-3">
                        <strong>
                          Tick the Tag Boxes below you want to assign. Use the
                          search box above the table to narrow the list down by
                          Tag Box ID first if there are a lot of rows.
                        </strong>
                      </p>

                      <table
                        ref={tableElRef}
                        id="tagbox-datatable"
                        className="table table-bordered nowrap"
                      >
                        <thead>
                          <tr>
                            <th>Select</th>
                            <th>#</th>
                            <th>Tag Box ID</th>
                            <th>Tags Count</th>
                            <th>Tag Boxed Date</th>
                            <th>Department</th>
                            <th>Assigned Dept Date</th>
                            <th>Status</th>
                            <th>Tags</th>
                          </tr>
                        </thead>
                        <tbody></tbody>
                      </table>

                      {/* "Selected Tag Boxes" preview — a genuine second
                          DataTable instance (see the useEffect above),
                          not a plain table, so it renders with the exact
                          same header styling/pagination/search controls
                          as the main table above. Only shown once at
                          least one box is selected. */}
                      {selectedTagBoxIDs.length > 0 && (
                        <div className="mt-4">
                          <h5 className="mb-2">
                            <strong>
                              Selected Tag Boxes ({selectedTagBoxIDs.length})
                            </strong>
                          </h5>
                          <table
                            ref={selectedTableElRef}
                            id="selected-tagbox-datatable"
                            className="table table-bordered dt-responsive nowrap w-100"
                          >
                            <thead>
                              <tr>
                                <th>SINo</th>
                                <th>Tag Box Code</th>
                                <th>Count</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody></tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="rightbar-overlay"></div>
    </div>
  );
}

export default OEMTagBoxAssignDept;
