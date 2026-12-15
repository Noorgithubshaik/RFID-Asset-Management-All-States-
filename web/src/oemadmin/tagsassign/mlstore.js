import React, { useState, useEffect, useRef } from 'react';
import "../../assets/css/admin-page-theme.css";
import Helmet from 'react-helmet';
import { format } from 'date-fns';
import $ from 'jquery';
import axios from "axios";
import Select, { createFilter } from 'react-select';

//Datatable Modules
import "datatables.net-dt/js/dataTables.dataTables";
import "datatables.net-dt/css/jquery.dataTables.min.css";
import './../../assets/css/bootstrap.min.css';
import './../../assets/css/icons.min.css';
import './../../assets/css/app.min.css';
import './../../assets/libs/jquery/jquery.min.js';
import './../../assets/libs/bootstrap/js/bootstrap.bundle.min.js';
import './../../assets/libs/metismenu/metisMenu.min.js';
import './../../assets/libs/simplebar/simplebar.min.js';
import './../../assets/libs/node-waves/waves.min.js';
import './../../assets/libs/apexcharts/apexcharts.min.js';
import './../../assets/js/pages/dashboard.init.js';

import Modal from 'react-bootstrap/Modal';
import Button from 'react-bootstrap/Button';

import SideMenu from './../../includes/oemadmin/sidemenu';
import { can } from "./../../common/permissions.js";
import TopMenu from './../../includes/oemadmin/topbar.js';
import SummaryCard from "../../common/SummaryCard.js";

// react-select styles. The menu is rendered in a portal on <body> so the
// cards / DataTable below can never clip or paint over the dropdown list.
const mlsSelectStyles = {
    container: (base) => ({ ...base, width: '100%' }),
    control: (base) => ({
        ...base,
        minHeight: 38,
        borderTopLeftRadius: 0,
        borderBottomLeftRadius: 0,
    }),
    menuPortal: (base) => ({ ...base, zIndex: 9999 }),
    option: (base) => ({ ...base, whiteSpace: 'normal' }),
};

// summary cards: shared component in src/common/SummaryCard.js

function OEMMLSpointDashboard() {
    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");

    const [date, setDate] = useState('');
    const current = new Date();

    useEffect(() => {
        setDate(format(new Date(), DAY_DATE_FORMAT));
        const interval = setInterval(() => {
            setDate(format(new Date(), DAY_DATE_FORMAT));
        }, 1000);
        return () => clearInterval(interval);
        // eslint-disable-next-line
    }, []);

    const logError = async (e, FunctionName) => {
        try {
            await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMMLSpointDashboard",
                FunctionName,
                Added_On: current
            });
        } catch (e2) {
            console.log(e2);
        }
        console.log(e);
    };

    /* ---------------- MLS Point dropdown ---------------- */
    const [optionsMLS, setOptionsMLS] = useState([]);
    const [loadingMLS, setLoadingMLS] = useState(false);
    const [selectedMLS, setSelectedMLS] = useState(null);

    // Summary cards — same layout as Godown/FCI: Tag Boxes (Total / Assigned /
    // Limit) and Tags (Total / Assigned / Active / Inactive), scoped to MLS.
    // GET /tagsDatasRoutes/getTagBoxSummary?stage=mls
    const [tagBoxSummary, setTagBoxSummary] = useState({
        totalTagBoxes: 0,
        assignedTagBoxes: 0,
        totalTagsCount: 0,
        assignedTags: 0,
        activeTags: 0,
        inactiveTags: 0,
        tagBoxLimit: 0,
    });

    const getTagBoxSummary = async () => {
        try {
            const response = await axios.get(
                `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagBoxSummary`,
                { params: { stage: "mls" } },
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
            logError(e, "getTagBoxSummary");
        }
    };

    const getMLSTable = async () => {
        try {
            setLoadingMLS(true);
            const response = await axios.get(
                `http://${API_HOST}:${API_PORT}/tcsmlspointRoutes/getAllActiveMlsPoint`
            );

            const payload = response.data;
            // Shape a) { success, data: [...] } - tolerated in case it's ever wrapped
            // Shape b) bare array - the expected shape, same as Godown's getAllGodowns.
            const rows = (payload && !Array.isArray(payload) && Array.isArray(payload.data))
                ? payload.data
                : (Array.isArray(payload) ? payload : []);

            // CONFIRM FIELD NAME: pcc_code / pcc_name / user_id are guesses
            // mirrored from Godown's getAllGodowns shape.
            const arr = rows.map((item) => ({
                label: item.pcc_code + " - " + item.pcc_name,
                value: String(item.pcc_code),
                mlsID: String(item.pcc_code),        // used for getTagBoxesForEntity (box list)
                mlsUserID: String(item.user_id),     // matches the MLS-side ID on tagsdata rows, if needed
                mlsName: item.pcc_name,
            }));
            setOptionsMLS(arr);
        } catch (e) {
            logError(e, "getMLSTable");
        } finally {
            setLoadingMLS(false);
        }
    };

    useEffect(() => {
        getMLSTable();
        getTagBoxSummary();
        // eslint-disable-next-line
    }, []);

    /* ---------------- Main table: Tag Boxes for selected MLS Point (server-side) ---------------- */
    const tableContainerRef = useRef(null);
    const dataTableRef = useRef(null);
    // Keep the currently-selected MLS point accessible inside the ajax closure
    // without having to rebuild the whole DataTable every render.
    const selectedMLSRef = useRef(null);
    useEffect(() => {
        selectedMLSRef.current = selectedMLS;
    }, [selectedMLS]);

    // The click handler below is bound once (inside the DataTable effect), so
    // it must call the *latest* openTagsModal through a ref, otherwise it
    // would keep using the first render's stale state (e.g. entriesPerPage).
    const openTagsModalRef = useRef(null);

    // Build the DataTable once, imperatively, inside an empty React-owned
    // container - React never diffs DOM that jQuery/DataTables mutates.
    // The MLS filter lives inside the ajax callback (via the ref above),
    // so switching MLS points just calls $table.ajax.reload() instead of
    // tearing the table down and rebuilding it.
    useEffect(() => {
        const container = tableContainerRef.current;
        if (!container) return;

        $.fn.dataTable.ext.errMode = 'console';

        $(container).empty();
        // NOTE: "dt-responsive" and "w-100" are intentionally NOT used.
        // Responsive mode hides columns that don't fit (so View Tags vanished
        // when zoomed in), and with scrollX the header and body are two
        // separate tables - forcing a width on the table makes the header bar
        // stop short of the rows. Horizontal scrolling is handled by scrollX.
        $(container).html(`
            <table id="mlsDatatable" class="table mls-table nowrap">
                <thead>
                    <tr>
                        <th>#</th>
                        <th>Tag Box ID</th>
                        <th>Tags Count</th>
                        <th>Tag Boxed Date</th>
                        <th>GodownID</th>
                        <th>AssignedGodownDate</th>
                        <th>Godown Status</th>
                        <th>Assigned MLS Date</th>
                        <th>MLS Status</th>
                        <th>Tags</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
        `);

        const $table = $(container).find('table').DataTable({
            processing: true,
            serverSide: true,
            searching: true,
            paging: true,
            scrollX: false,        // horizontal scrollbar when table is wider than the card
            responsive: false,
            pageLength: 10,
            ajax: function (data, callback) {
                const mls = selectedMLSRef.current;

                // Nothing selected yet - don't hit the server, just render empty.
                if (!mls || !mls.mlsID) {
                    callback({
                        draw: data.draw,
                        recordsTotal: 0,
                        recordsFiltered: 0,
                        data: [],
                    });
                    return;
                }

                const search = data.search?.value || "";
                const limit = data.length > 0 ? data.length : 10000;
                const page = Math.floor(data.start / limit) + 1;

                const params = { page, limit };
                if (search) {
                    params.search = search;
                }

                axios
                    .get(
                        `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagBoxesForEntity/mls/${mls.mlsID}`,
                        { params },
                    )
                    .then((response) => {
                        const payload = response.data;

                        // Shape a) { success, data: [...], pagination: {...} }
                        if (payload && !Array.isArray(payload) && Array.isArray(payload.data)) {
                            const rows = payload.data;
                            const total = payload.pagination?.totalRecords ?? rows.length;

                            callback({
                                draw: data.draw,
                                recordsTotal: total,
                                recordsFiltered: total,
                                data: rows,
                            });
                            return;
                        }

                        // Shape b) bare array - backend not yet paginating.
                        const rows = Array.isArray(payload) ? payload : [];
                        callback({
                            draw: data.draw,
                            recordsTotal: rows.length,
                            recordsFiltered: rows.length,
                            data: rows,
                        });
                    })
                    .catch((error) => {
                        logError(error, "loadTagBoxRows");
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
                { data: 'TagBoxCode', defaultContent: '' },
                { data: 'TagsCount', defaultContent: '0' },
                {
                    data: 'TagBoxedDate',
                    defaultContent: '',
                    render: (d) => (d ? new Date(d).toLocaleString() : '-'),
                },
                {
                    // CONFIRM FIELD NAME - previous stage (Godown/FCI) id
                    data: 'FCIID',
                    defaultContent: '<span class="text-muted">-</span>',
                },
                {
                    // CONFIRM FIELD NAME - previous stage (Godown/FCI) assigned date
                    data: 'DateAssignedFCI',
                    defaultContent: '',
                    render: (d) => (d ? new Date(d).toLocaleString() : '-'),
                },
                {
                    // CONFIRM FIELD NAME - previous stage (Godown/FCI) status
                    data: 'FCIAssignedStatus',
                    orderable: false,
                    searchable: false,
                    render: function (data) {
                        return String(data) === '1'
                            ? '<span class="badge bg-success">Assigned</span>'
                            : '<span class="badge bg-warning">Pending</span>';
                    },
                },
                {
                    // CONFIRM FIELD NAME - current stage (MLS) assigned date
                    data: 'DateAssignedMLS',
                    defaultContent: '',
                    render: (d) => (d ? new Date(d).toLocaleString() : '-'),
                },
                {
                    // CONFIRM FIELD NAME - current stage (MLS) status
                    data: 'MLSAssignedStatus',
                    orderable: false,
                    searchable: false,
                    render: function (data) {
                        return String(data) === '1'
                            ? '<span class="badge bg-success">Assigned</span>'
                            : '<span class="badge bg-warning">Pending</span>';
                    },
                },
                {
                    data: null,
                    orderable: false,
                    searchable: false,
                    render: function (data, type, row) {
                        if (!can("MLSPoint", "view")) return "";
                        return `<button type="button" class="view-tags-pill view-tags-btn" data-tagboxcode="${row.TagBoxCode}">
                                    <i class="fa fa-eye"></i> View Tags
                                </button>`;
                    },
                },
            ],

            order: [[1, 'asc']],
            // Updated dynamically when the MLS point changes (see effect below).
            language: {
                emptyTable: 'Select an MLS Point to view Tag Boxes',
            },
        });

        // With scrollX, DataTables splits header and body into two tables, so
        // realign the columns after every redraw.
        $table.on('draw', function () {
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
        $(window).on('resize', adjustCols);
        const settleTimer = setTimeout(adjustCols, 300);

        // Delegated click handler survives redraws.
        $(container).on('click', '.view-tags-btn', function () {
            const tagBoxCode = $(this).data('tagboxcode');
            if (openTagsModalRef.current) {
                openTagsModalRef.current(tagBoxCode);
            }
        });

        dataTableRef.current = $table;

        return () => {
            clearTimeout(settleTimer);
            $(window).off('resize', adjustCols);
            $(container).off('click', '.view-tags-btn');
            $table.off('draw');
            $table.destroy();
            dataTableRef.current = null;
            $(container).empty();
        };
        // eslint-disable-next-line
    }, []);

    // MLS Point changed - reload the same table from page 1 instead of rebuilding it,
    // and keep the "empty table" message in sync with whether an MLS point is picked.
    useEffect(() => {
        const dt = dataTableRef.current;
        if (!dt) return;

        try {
            dt.settings()[0].oLanguage.sEmptyTable = selectedMLS
                ? 'No Tag Boxes assigned to this MLS Point'
                : 'Select an MLS Point to view Tag Boxes';
        } catch (e) {
            // non-fatal: message just stays as it was
        }

        dt.page(0).ajax.reload(null, false);
        // eslint-disable-next-line
    }, [selectedMLS]);

    /* ---------------- View Tags modal state ---------------- */
    const [showModal, setShowModal] = useState(false);
    const [modalTagBoxCode, setModalTagBoxCode] = useState('');
    const [tags, setTags] = useState([]);
    const [loadingTags, setLoadingTags] = useState(false);
    const [tagSearch, setTagSearch] = useState('');
    const [entriesPerPage, setEntriesPerPage] = useState(10);
    const [tagsPagination, setTagsPagination] = useState({ currentPage: 1, totalPages: 1, totalRecords: 0 });
    const [tagsSummary, setTagsSummary] = useState({ total: 0, active: 0, inactive: 0 });
    const searchDebounceRef = useRef(null);

    const loadTags = async (tagBoxCode, page = 1, search = '', limit = entriesPerPage) => {
        const mls = selectedMLSRef.current;
        if (!tagBoxCode || !mls) return;
        setLoadingTags(true);
        try {
            const response = await axios.get(
                `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagsForEntityBox/mls/${mls.mlsID}/${tagBoxCode}`,
                { params: { page, limit, search } }
            );

            const rawTags = response.data.data || [];

            // NOTE: backend has no per-tag Status field yet - every tag returned here
            // is treated as "Active". Update this mapping once a real status field exists.
            const normalized = rawTags.map((t) => ({
                InternalID1: t.InternalID1,
                SLNo: t.SLNo,
                UniqueSerialNo: t.UniqueSerialNo,
                RFID: t.InternalID1 || '-',
                DeviceID: t.DeviceID || '-',
                Status: 'Active',
            }));

            setTags(normalized);

            const pagination = response.data.pagination || { currentPage: page, totalPages: 1, totalRecords: normalized.length };
            setTagsPagination(pagination);
            // NOTE: tagsSummary (Total/Active/Inactive) is intentionally NOT updated
            // here - it's fixed once per box in loadTagsSummary below, so it doesn't
            // shift as the user types into the search box.
        } catch (e) {
            logError(e, "loadTags");
        } finally {
            setLoadingTags(false);
        }
    };

    // Box-level totals, fetched once with no search filter so they stay fixed
    // regardless of whatever the user later searches for inside the modal.
    const loadTagsSummary = async (tagBoxCode) => {
        const mls = selectedMLSRef.current;
        if (!tagBoxCode || !mls) return;
        try {
            const response = await axios.get(
                `http://${API_HOST}:${API_PORT}/tagsDatasRoutes/getTagsForEntityBox/mls/${mls.mlsID}/${tagBoxCode}`,
                { params: { page: 1, limit: 1, search: '' } }
            );
            const total = response.data.pagination?.totalRecords ?? 0;

            // No summary block from backend - derive from the unfiltered total.
            // inactive stays 0 until backend exposes a real inactive concept.
            setTagsSummary({
                total,
                active: total,
                inactive: 0,
            });
        } catch (e) {
            logError(e, "loadTagsSummary");
        }
    };

    const openTagsModal = (tagBoxCode) => {
        setModalTagBoxCode(tagBoxCode);
        setTags([]);
        setTagSearch('');
        setTagsSummary({ total: 0, active: 0, inactive: 0 });
        setShowModal(true);
        loadTags(tagBoxCode, 1, '', entriesPerPage);
        loadTagsSummary(tagBoxCode);
    };
    // Always point the ref at the latest closure (fresh entriesPerPage etc.)
    openTagsModalRef.current = openTagsModal;

    const handleTagSearchChange = (e) => {
        const val = e.target.value;
        setTagSearch(val);
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = setTimeout(() => {
            loadTags(modalTagBoxCode, 1, val, entriesPerPage);
        }, 350);
    };

    const handleEntriesPerPageChange = (e) => {
        const val = Number(e.target.value);
        setEntriesPerPage(val);
        loadTags(modalTagBoxCode, 1, tagSearch, val);
    };

    const handleCloseModal = () => {
        setShowModal(false);
        setModalTagBoxCode('');
        setTags([]);
        setTagSearch('');
        setTagsSummary({ total: 0, active: 0, inactive: 0 });
    };

    const goToTagsPage = (page) => {
        if (page < 1 || page > tagsPagination.totalPages) return;
        loadTags(modalTagBoxCode, page, tagSearch, entriesPerPage);
    };

    const rangeStart = tagsPagination.totalRecords === 0
        ? 0
        : (tagsPagination.currentPage - 1) * entriesPerPage + 1;
    const rangeEnd = Math.min(tagsPagination.currentPage * entriesPerPage, tagsPagination.totalRecords);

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
            label: "Assigned Tag Boxes To MLS Point",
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
            <Helmet>
                <title>MLS Point Dashboard</title>
            </Helmet>

            {/* ---------------- Styling ---------------- */}
            <style>{`
                .card-header-navy {
                    background-color: #16224a;
                    color: #ffffff;
                    padding: 14px 20px;
                    border-radius: 6px 6px 0 0;
                    font-weight: 600;
                    font-size: 1.05rem;
                }
                .mls-select-card .card-body {
                    padding: 24px;
                }
                .mls-select-label {
                    font-weight: 500;
                    margin-bottom: 8px;
                    display: block;
                }
                .mls-select-wrapper {
                    display: flex;
                    align-items: stretch;
                    width: 100%;
                    max-width: 420px;
                }
                .mls-select-icon {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    width: 42px;
                    background-color: #f1f3f9;
                    border: 1px solid #dcdfe6;
                    border-right: none;
                    border-radius: 4px 0 0 4px;
                    color: #16224a;
                    font-size: 1.1rem;
                }
                .mls-select-wrapper .mls-select-inner {
                    flex: 1 1 auto;
                    min-width: 0;
                }
                .mls-select-wrapper .mls-select-inner .react-select__control {
                    border-radius: 0 4px 4px 0;
                }

                /* Class-based selectors (not #mlsDatatable): with scrollX,
                   DataTables clones the header into a separate table and drops
                   the id, so an id selector would lose the navy header. */
                .mls-table thead th {
                    background-color: #16224a;
                    color: #ffffff;
                    border-color: #16224a;
                    font-weight: 500;
                    vertical-align: middle;
                }
                .mls-table tbody td {
                    vertical-align: middle;
                }

                /* Always show the horizontal scrollbar when the table is wider than the card */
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

                #tagsModalTable thead th {
                    background-color: #16224a;
                    color: #ffffff;
                    border-color: #16224a;
                    font-weight: 500;
                    vertical-align: middle;
                }
                #tagsModalTable tbody td {
                    vertical-align: middle;
                }
                .status-badge {
                    display: inline-block;
                    padding: 3px 12px;
                    border-radius: 20px;
                    font-size: 0.8rem;
                    font-weight: 500;
                }
                .status-pending {
                    background-color: #fff0d6;
                    color: #f5a623;
                }
                .status-assigned, .status-active {
                    background-color: #dff4e8;
                    color: #2ecc71;
                }
                .status-inactive {
                    background-color: #fde3e3;
                    color: #e74c3c;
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

                .tags-summary-card {
                    border: 1px solid #e6e6e6;
                    border-radius: 8px;
                    text-align: center;
                    padding: 16px 8px;
                }
                .tags-summary-card .label {
                    color: #8a94a6;
                    font-size: 0.85rem;
                    margin-bottom: 6px;
                }
                .tags-summary-card .value {
                    font-size: 1.6rem;
                    font-weight: 600;
                }
                .tags-summary-card .value.active { color: #2ecc71; }
                .tags-summary-card .value.inactive { color: #e74c3c; }
                .status-text-active { color: #2ecc71; font-weight: 500; }
                .status-text-inactive { color: #e74c3c; font-weight: 500; }
            `}</style>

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
                                                <li className="breadcrumb-item"><a href="">Tags Assigned</a></li>
                                                <li className="breadcrumb-item active">MLS Point</li>
                                            </ol>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Summary cards — RFID TAG BOXES / RFID TAGS, MLS Point stage */}
                            <div className="row mb-3">
                                <div className="col-12">
                                    <div
                                        className="text-muted mb-2"
                                        style={{ fontSize: "13px", fontWeight: 600 }}
                                    >
                                        RFID TAG BOXES
                                    </div>
                                    <div className="d-flex flex-wrap mb-3" style={{ gap: "16px" }}>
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

                            {/* ---------------- Card 1: MLS Point selector ---------------- */}
                            <div className="row">
                                <div className="col-12 col-lg-6">
                                    <div className="card mls-select-card">
                                        <div className="card-header-navy">MLS Points</div>
                                        <div className="card-body">
                                            <label className="mls-select-label">MLS Point</label>
                                            <div className="mls-select-wrapper">
                                                <div className="mls-select-icon">
                                                    <i className="mdi mdi-warehouse"></i>
                                                </div>
                                                <div className="mls-select-inner">
                                                    <Select
                                                        classNamePrefix="react-select"
                                                        options={optionsMLS}
                                                        value={selectedMLS}
                                                        onChange={(opt) => setSelectedMLS(opt)}
                                                        isLoading={loadingMLS}
                                                        isClearable
                                                        placeholder={loadingMLS ? 'Loading MLS Points...' : 'Select an MLS Point'}
                                                        noOptionsMessage={() => 'No MLS Points found'}
                                                        filterOption={createFilter({ ignoreAccents: false })}
                                                        menuPortalTarget={document.body}
                                                        menuPosition="fixed"
                                                        styles={mlsSelectStyles}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ---------------- Card 2: Main Tag Box table ---------------- */}
                            <div className="row">
                                <div className="col-12">
                                    <div className="card">
                                        <div className="card-body">
                                            {/* React only owns this empty div; DataTables builds/destroys the table inside it */}
                                            <div ref={tableContainerRef}></div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                        </div>
                    </div>
                </div>
            </div>

            {/* ---------------- View Tags Modal ---------------- */}
            <Modal show={showModal} onHide={handleCloseModal} size="lg" animation={false}>
                <Modal.Header closeButton>
                    <Modal.Title>
                        Tags in Tag Box {modalTagBoxCode}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <div className="row mb-4">
                        <div className="col-4">
                            <div className="tags-summary-card">
                                <div className="label">Total Tags</div>
                                <div className="value">{tagsSummary.total}</div>
                            </div>
                        </div>
                        <div className="col-4">
                            <div className="tags-summary-card">
                                <div className="label">Active</div>
                                <div className="value active">{tagsSummary.active}</div>
                            </div>
                        </div>
                        <div className="col-4">
                            <div className="tags-summary-card">
                                <div className="label">Inactive</div>
                                <div className="value inactive">{tagsSummary.inactive}</div>
                            </div>
                        </div>
                    </div>

                    <div className="row mb-3 align-items-center">
                        <div className="col-auto d-flex align-items-center">
                            <span className="me-2">Show</span>
                            <select
                                className="form-select form-select-sm"
                                style={{ width: 'auto' }}
                                value={entriesPerPage}
                                onChange={handleEntriesPerPageChange}
                            >
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>
                            <span className="ms-2">entries</span>
                        </div>
                        <div className="col d-flex justify-content-end align-items-center">
                            <span className="me-2">Search:</span>
                            <input
                                type="text"
                                className="form-control form-control-sm"
                                style={{ maxWidth: '220px' }}
                                value={tagSearch}
                                onChange={handleTagSearchChange}
                            />
                        </div>
                    </div>

                    <div className="table-responsive">
                        <table id="tagsModalTable" className="table table-bordered table-sm">
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Unique Serial No</th>
                                    <th>RFID</th>
                                    <th>Device ID</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loadingTags ? (
                                    <tr><td colSpan="5" className="text-center">Loading...</td></tr>
                                ) : tags.length === 0 ? (
                                    <tr><td colSpan="5" className="text-center">No tags found</td></tr>
                                ) : (
                                    tags.map((t, idx) => (
                                        <tr key={t.InternalID1 || idx}>
                                            <td>{(tagsPagination.currentPage - 1) * entriesPerPage + idx + 1}</td>
                                            <td>{t.UniqueSerialNo}</td>
                                            <td>{t.RFID}</td>
                                            <td>{t.DeviceID}</td>
                                            <td>
                                                <span className="status-text-active">{t.Status}</span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="d-flex justify-content-between align-items-center">
                        <small className="text-muted">
                            Showing {rangeStart} to {rangeEnd} of {tagsPagination.totalRecords} entries
                        </small>
                        {tagsPagination.totalPages > 1 && (
                            <div className="d-flex align-items-center">
                                <Button
                                    size="sm"
                                    variant="light"
                                    className="me-2"
                                    disabled={tagsPagination.currentPage <= 1}
                                    onClick={() => goToTagsPage(tagsPagination.currentPage - 1)}
                                >
                                    Previous
                                </Button>
                                <span className="border rounded px-2 py-1 me-2">{tagsPagination.currentPage}</span>
                                <Button
                                    size="sm"
                                    variant="light"
                                    disabled={tagsPagination.currentPage >= tagsPagination.totalPages}
                                    onClick={() => goToTagsPage(tagsPagination.currentPage + 1)}
                                >
                                    Next
                                </Button>
                            </div>
                        )}
                    </div>
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="primary" onClick={handleCloseModal}>Close</Button>
                </Modal.Footer>
            </Modal>

            <div className="rightbar-overlay"></div>
        </div>
    );
}

export default OEMMLSpointDashboard;
