import React, { useState, useEffect, useRef } from "react";
import "../../assets/css/admin-page-theme.css";
import Helmet from "react-helmet";
import { format } from "date-fns";
import $ from "jquery";
import axios from "axios";
import Select, { createFilter } from "react-select";

import Button from "react-bootstrap/Button";
import Modal from "react-bootstrap/Modal";

//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import "./../../assets/css/bootstrap.min.css";
import "./../../assets/css/icons.min.css";
import "./../../assets/css/app.min.css";
import "./../../assets/libs/jquery/jquery.min.js";
import "./../../assets/libs/bootstrap/js/bootstrap.bundle.min.js";
import "./../../assets/libs/metismenu/metisMenu.min.js";
import "./../../assets/libs/simplebar/simplebar.min.js";
import "./../../assets/libs/node-waves/waves.min.js";
import "./../../assets/libs/apexcharts/apexcharts.min.js";
import "./../../assets/js/pages/dashboard.init.js";

import SideMenu from "./../../includes/oemadmin/sidemenu";
import { can, isEntityUser, getEntitySession } from "./../../common/permissions.js";
import TopMenu from "./../../includes/oemadmin/topbar.js";
import ImgInfo from "./../../images/info.png";
import SummaryCard from "../../common/SummaryCard.js";

// summary cards: shared component in src/common/SummaryCard.js

function OEMTagsAssignRiceMill() {
  let API_HOST = localStorage.getItem("API_HOST");
  let API_PORT = localStorage.getItem("API_PORT");
  // a Department user only sees / assigns the tag boxes given to its own department
  const entitySession = isEntityUser() ? getEntitySession() : null;
  const ownDeptID = entitySession && entitySession.type === "dept" ? entitySession.code : "";
  let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

  const [date, setDate] = useState("");

  // Rice Mill select
  const [riceMillID, setRiceMillID] = useState("");
  const [riceMillName, setRiceMillName] = useState("");
  const [optionsRM, setOptionsRM] = useState([]);
  const [loadingRM, setLoadingRM] = useState(false);

  // Summary cards — Tag Boxes group (Total / Assigned / Limit) and
  // Tags group (Total / Assigned / Active / Inactive), scoped to the
  // Rice Mill stage.
  const [tagBoxSummary, setTagBoxSummary] = useState({
    totalTagBoxes: 0,
    assignedTagBoxes: 0,
    totalTagsCount: 0,
    assignedTags: 0,
    activeTags: 0,
    inactiveTags: 0,
    tagBoxLimit: 0,
  });

  // Row selection (checkboxes) for the "assign to rice mill" action.
  // This is now the ONLY source of which Tag Boxes get assigned.
  const [selectedTagBoxIDs, setSelectedTagBoxIDs] = useState([]);
  const selectedTagBoxIDsRef = useRef([]);
  useEffect(() => {
    selectedTagBoxIDsRef.current = selectedTagBoxIDs;
  }, [selectedTagBoxIDs]);

  // Full row snapshot (TagBoxCode / TagsCount / AssignedRiceMillStatus) for
  // every currently-selected Tag Box, keyed by TagBoxCode. Captured off the
  // DataTable row at the moment its checkbox is ticked, so the "Selected
  // Tag Boxes" preview table can show Count/Status without a second
  // network call — it just reads this.
  const [selectedRowsMap, setSelectedRowsMap] = useState({});

  // Errors
  const [errTagBox, setErrTagBox] = useState("");
  const [errRiceMill, setErrRiceMill] = useState("");

  // Success modal
  const [modalState, setModalState] = useState(false);
  const [assignedCount, setAssignedCount] = useState(0);
  const [assignedBoxCount, setAssignedBoxCount] = useState(0);
  const [assignedRiceMillID, setAssignedRiceMillID] = useState("");
  const [assignedRiceMillName, setAssignedRiceMillName] = useState("");

  // View Tags modal
  const [viewTagsOpen, setViewTagsOpen] = useState(false);
  const [viewTagsBoxID, setViewTagsBoxID] = useState("");
  const [viewTagsTotalRecords, setViewTagsTotalRecords] = useState(0);
  const [viewTagsActiveCount, setViewTagsActiveCount] = useState(0);
  const [viewTagsInactiveCount, setViewTagsInactiveCount] = useState(0);
  const viewTagsTableElRef = useRef(null);
  const viewTagsDataTableRef = useRef(null);

  const riceMillSelectRef = useRef();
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
    getRiceMillTable();
    getTagBoxSummary();
  }, []);

  const getRiceMillTable = async () => {
    try {
      setLoadingRM(true);
      const response = await axios.get(
        `http://${API_HOST}:${API_PORT}/tcsRiceMillRoutes/getActiveRiceMills`,
      );
      const arr = response.data.map((item) => ({
        label: item.pcc_code + " - " + item.pcc_name,
        value: String(item.pcc_code),
        riceMillID: String(item.pcc_code),
        riceMillName: item.pcc_name,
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
  // (Total / Assigned / Active / Inactive), scoped to Rice Mill.
  //
  // Hits GET /tagsDatasRoutes/getTagBoxSummary?stage=ricemill, expected
  // to return the same shape as the Dept page's call:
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
        { params: { stage: "ricemill" } },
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
  // Main DataTable — getPaginatedTagBoxesRM, filtered to boxes eligible for
  // Rice Mill assignment (AssignedDeptStatus=1)
  //
  // Horizontal scrolling: scrollX is on, and autoWidth / the w-100 class
  // are intentionally NOT used — with scrollX the header and body are two
  // separate tables, and fixing their widths independently is what made
  // the header bar stop short of the rows.
  // -----------------------------
  useEffect(() => {
    $.fn.dataTable.ext.errMode = "console";

    const $table = $(tableElRef.current).DataTable({
      processing: true,
      serverSide: true,
      searching: true,
      paging: true,
      scrollX: false,
      responsive: false,
      pageLength: 10,
      ajax: function (data, callback) {
        const search = data.search?.value || "";

        const limit = data.length > 0 ? data.length : 10000;
        const page = Math.floor(data.start / limit) + 1;

        const params = {
          page,
          limit,
          AssignedDeptStatus: 1,
          // AssignedRiceMillStatus removed — backend no longer filters on
          // it, so both Assigned and Pending Rice Mill boxes are returned.
        };
        if (ownDeptID) params.DepartmentID = ownDeptID;
        if (search) {
          params.search = search;
        }

        axios
          .get(
            `http://${API_HOST}:${API_PORT}/tagBoxRoutes/getPaginatedTagBoxesRM`,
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
              String(row.AssignedRiceMillStatus) === "1" ? "disabled" : "";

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

        // Department columns
        {
          data: "DepartmentID",
          defaultContent: '<span class="text-muted">-</span>',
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

        // Rice Mill columns
        {
          data: "RicemillID",
          defaultContent: '<span class="text-muted">Unassigned</span>',
        },

        {
          data: "AssignedRiceMillDate",
          defaultContent: "",
          render: (d) => (d ? new Date(d).toLocaleString() : ""),
        },

        {
          data: "AssignedRiceMillStatus",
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
            if (!data || !can("AssignRiceMill", "view")) return "";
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

      // Pull the full row (TagsCount, AssignedRiceMillStatus, etc.)
      // straight from the DataTable API for whichever <tr> this checkbox
      // lives in, so the preview table below has Count/Status without
      // re-fetching.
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
            AssignedRiceMillStatus: rowData?.AssignedRiceMillStatus ?? "0",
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

  const getRiceValue = (selectedOption) => {
    const newValue = selectedOption ? String(selectedOption.value) : "";
    const newName = selectedOption ? selectedOption.riceMillName : "";
    setRiceMillID(newValue);
    setRiceMillName(newName);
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
  // markup DataTables itself generates. Paging/searching/info are off
  // since this is just a summary of the current selection.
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
        AssignedRiceMillStatus: row.AssignedRiceMillStatus ?? "0",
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
      responsive: false,
      columns: [
        { data: "sino" },
        { data: "TagBoxCode" },
        { data: "TagsCount" },
        {
          data: "AssignedRiceMillStatus",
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
  // Separate, unfiltered request — must not change when the user types
  // into the DataTable's own search box below.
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
      // Backend returns 404 when a box has no tags at all.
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
  // Assign selected Tag Boxes to Rice Mill
  // -----------------------------
  const assignTagBoxesToRiceMill = async () => {
    try {
      if (selectedTagBoxIDs.length === 0) {
        setErrTagBox("Select at least one Tag Box from the table below");
        return;
      }

      if (!riceMillID) {
        setErrRiceMill("Select the Rice Mill");
        riceMillSelectRef.current?.focus();
        return;
      }

      setErrTagBox("");
      setErrRiceMill("");

      const response = await axios.post(
        `http://${API_HOST}:${API_PORT}/tagBoxRoutes/assignTagBoxesToRiceMill`,
        {
          TagBoxCodeList: selectedTagBoxIDs,
          RicemillID: riceMillID,
          // the server checks that every box belongs to this department
          ...(ownDeptID ? { DepartmentID: ownDeptID } : {}),
        },
      );

      if (response.data.success) {
        setAssignedCount(
          response.data.data?.TagsAssignedCount ?? selectedTagBoxIDs.length,
        );
        setAssignedBoxCount(selectedTagBoxIDs.length);
        setAssignedRiceMillID(riceMillID);
        setAssignedRiceMillName(
          response.data.data?.RiceMillName ?? riceMillName,
        );

        // Clear the row checkboxes / selection.
        setSelectedTagBoxIDs([]);
        selectedTagBoxIDsRef.current = [];
        setSelectedRowsMap({});

        // Clear the Rice Mill field so the next assignment starts fresh.
        setRiceMillID("");
        setRiceMillName("");

        setModalState("modal-success");

        // Refresh the main table — assigned rows now show their new
        // Rice Mill/status and their checkboxes become disabled.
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
      console.error("Error assigning Tag Boxes to Rice Mill:", error);
      setErrTagBox(
        error.response?.data?.message ||
          "Failed to assign Tag Boxes to Rice Mill",
      );
    }
  };

  const handleCloseSuccess = () => {
    setModalState("close");
  };

  // -----------------------------
  // Summary card definitions — grouped into "Tag Boxes" and "Tags", same
  // convention as the Dept page. Color carries meaning: blue = neutral
  // total/limit, green = assigned/active, red = inactive.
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
      label: "Assigned Tag Boxes To RiceMill",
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
            Box(es) assigned successfully to <b>{assignedRiceMillID}</b> -{" "}
            <b>{assignedRiceMillName}</b>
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
        <title>Assign Tag Boxes to Rice Mill</title>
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
                          RiceMill assign
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </div>

              {/* Summary cards — grouped "RFID TAG BOXES" / "RFID TAGS"
                  sections, placed at the very top of the page, above the
                  "Assign to Rice Mill" heading bar. Same structure as
                  the Dept-assign page's own card section. */}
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

              {/* Page-level heading — dark navy bar to match the main
                  DataTable's header color, no step badge. Mirrors the
                  Dept-assign page's heading. */}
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
                      Assign to Rice Mill
                    </h4>
                  </div>
                </div>
              </div>

              {/* Rice Mill card — select a Rice Mill, then Assign. The
                  Assign button is centered in the card. A plain "Rice
                  Mill" card-title replaces the old step-badge heading. */}
              <div className="row">
                <div className="col-12 col-lg-6">
                  <div className="card">
                    <div className="card-body">
                      <h5 className="card-title mb-3">Rice Mill</h5>
                      <div className="row mb-4">
                        <div className="input-group flex-nowrap">
                          <div className="input-group-text">
                            <i className="fa fa-building"></i>
                          </div>
                          <Select
                            ref={riceMillSelectRef}
                            isLoading={loadingRM}
                            isClearable
                            classNamePrefix="select"
                            options={optionsRM}
                            value={
                              optionsRM.find(
                                (item) =>
                                  String(item.value) === String(riceMillID),
                              ) || null
                            }
                            onChange={getRiceValue}
                            placeholder={
                              loadingRM
                                ? "Loading Rice Mill..."
                                : "Select a Rice Mill"
                            }
                            noOptionsMessage={() => "No Rice Mills found"}
                            filterOption={createFilter({
                              ignoreAccents: false,
                            })}
                            menuPortalTarget={document.body}
                            menuPosition="fixed"
                            styles={{
                              container: (base) => ({
                                ...base,
                                flex: "1 1 auto",
                                width: "1%",
                              }),
                              control: (base) => ({
                                ...base,
                                minHeight: 38,
                                borderTopLeftRadius: 0,
                                borderBottomLeftRadius: 0,
                              }),
                              menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                            }}
                          />
                        </div>
                        <small className="form-text errorText">
                          {errRiceMill}
                        </small>
                      </div>

                      <div className="row">
                        <div className="col-12 d-flex justify-content-center">
                          {can("AssignRiceMill", "add") ? (
                            <button
                              onClick={assignTagBoxesToRiceMill}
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

              {/* Selection summary sentence — sits below the Rice Mill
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

              {/* Tag Box table card — separate card again, without its
                  own heading now that the page-level heading above covers
                  the whole flow. */}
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
                        id="tagbox-ricemill-datatable"
                        className="table table-bordered nowrap"
                      >
                        <thead>
                          <tr>
                            <th>Select</th>
                            <th>#</th>
                            <th>Tag Box ID</th>
                            <th>Tags Count</th>
                            <th>Tag Boxed Date</th>
                            <th>DepartmentID</th>
                            <th>AssinedDeptDate</th>
                            <th>Dept Status</th>
                            <th>RicemillID</th>
                            <th>AssignedRiceMillDate</th>
                            <th>RiceMill Status</th>
                            <th>Tags</th>
                          </tr>
                        </thead>
                        <tbody></tbody>
                      </table>

                      {/* "Selected Tag Boxes" preview — a genuine second
                          DataTable instance (see the useEffect above),
                          not a plain table, so it renders with the exact
                          same header styling as the main table above.
                          Only shown once at least one box is selected. */}
                      {selectedTagBoxIDs.length > 0 && (
                        <div className="mt-4">
                          <h5 className="mb-2">
                            <strong>
                              Selected Tag Boxes ({selectedTagBoxIDs.length})
                            </strong>
                          </h5>
                          <table
                            ref={selectedTableElRef}
                            id="selected-tagbox-ricemill-datatable"
                            className="table table-bordered nowrap w-100"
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

export default OEMTagsAssignRiceMill;
