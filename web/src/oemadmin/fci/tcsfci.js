import React, { useState, useEffect, useRef }
from 'react';
import "../../assets/css/admin-page-theme.css";
import ReactDOM from 'react-dom/client';
import Helmet from 'react-helmet';
import { format }
from 'date-fns';
import $ from 'jquery';
import Popper from 'popper.js';
import axios from "axios";
import { Link, useLocation, useNavigate  }
from "react-router-dom";

import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';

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
//import './../assets/js/app.js';

import SideMenu from  './../../includes/oemadmin/sidemenu';
import { can } from './../../common/permissions.js';
import TopMenu from  './../../includes/oemadmin/topbar.js';

import ImgError from './../../images/error.png';
import ImgInfo from './../../images/info.png';
import Gears from './../../images/gears.gif';

import {titleCase, increaseErrorID}
from './../../common/functions.js';
import { tagCountColumn, attachTagCounts, EntityTagsModal } from './../../common/entityTags.js';
import SyncRMGDButton from './../../common/SyncRMGDButton.js';
import { notify } from "../../common/notify.js";
function TCSGodowns() {
    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
    let CLIENT_ID = localStorage.getItem("USER_CLIENTID");
    const canUpdateStatus = can("FCI", "status");

    let current_date = "";
    let current = new Date();

    const[date, setDate] = useState('');

    const tableElRef = useRef(null);     // HTML element
    const dataTableRef = useRef(null);
    const refreshTable = () => {
        if (dataTableRef.current) dataTableRef.current.ajax.reload(null, false);
    };
    

    const navigate = useNavigate();
    window.viewHub = (aid) => {
        navigate('/oemvricemill', {state: {aid}});
    };

    window.editHub = (aid) => {
        navigate('/oemehubs', {state: {aid}});
    };


    window.deleteHub = (username, filename) => {
        handleShowSucess();
        setVal1(username);

    };

    // Status change message box: type is "" (hidden) | "confirm" | "success" | "error"
    const [statusModal, setStatusModal] = useState({ type: "", id: "", current: "", message: "" });

    // Step 1: clicking Enable/Disable only opens the confirm message box
    window.updateLocationStatus = (recordID, currentStatus) => {
        if (!can("FCI", "status")) return;
        setStatusModal({ type: "confirm", id: recordID, current: String(currentStatus), message: "" });
    };

    // Step 2: user confirmed in the message box, call the API
    const confirmStatusChange = async () => {
        const nextStatus = statusModal.current === "1" ? "0" : "1";
        try {
            const response = await axios.post(`http://${API_HOST}:${API_PORT}/tcsDownRoutes/updateFCIStatus`, {
                id: statusModal.id,
                status: nextStatus,
                UserName: localStorage.getItem("USER_USERNAME"),
                UserRole: localStorage.getItem("USER_ROLE")
            });
            if (response.data?.success === false) throw new Error(response.data.message || "Status update failed");
            setStatusModal({
                type: "success",
                id: "",
                current: "",
                message: nextStatus === "1" ? "Enabled Successfully" : "Disabled Successfully"
            });
            if (dataTableRef.current) dataTableRef.current.ajax.reload(null, false);
        } catch (error) {
            setStatusModal({
                type: "error",
                id: "",
                current: "",
                message: error.response?.data?.message || error.message || "Unable to update status"
            });
        }
    };

    const closeStatusModal = () => {
        setStatusModal({ type: "", id: "", current: "", message: "" });
    };

    // entity whose tags are shown in the Total Tags modal (null = closed)
    const [tagsEntity, setTagsEntity] = useState(null);

    useEffect(() => {
        $.fn.dataTable.ext.errMode = 'console';
        const $table = $(tableElRef.current).DataTable({
            processing: true,
            serverSide: true,
            paging: true,
            searching: true,
            responsive: true,
            ajax: {
                url: `http://${API_HOST}:${API_PORT}/tcsDownRoutes/getPaginatedFCIs`,
                type: 'POST',
                contentType: 'application/json',
                data: function (d) {
                    d.ClientID = CLIENT_ID;
                    return JSON.stringify(d);
                },
                dataSrc: function (json) {
                    return json.data;
                }
            },
            columns: [
                {data: 'id'},
                {data: 'pcc_name'},
                {data: 'user_id'},
                {data: 'pcc_code'},
                tagCountColumn(),
                {
                    data: 'status',
                    title: 'Status',
                    orderable: false,
                    render: function (data, type, row) {
                        const enabled = String(data) === '1';
                        const badge = enabled
                            ? '<span class="badge bg-success">Enabled</span>'
                            : '<span class="badge bg-danger">Disabled</span>';
                        return badge;
                    }
                },
...(canUpdateStatus ? [{
                    data: 'status',
                    title: 'Action',
                    orderable: false,
                    searchable: false,
                    className: 'text-center',
                    render: function (data, type, row) {
                        if (!can("FCI", "status")) return "";
                        const enabled = String(data) === '1';
                        const color = enabled ? '#dc3545' : '#198754';
                        const icon = enabled ? 'fa-ban' : 'fa-check-circle';
                        const label = enabled ? 'Disable' : 'Enable';
                        return `<button type="button"
                                    onclick="updateLocationStatus('${row.id}', '${enabled ? '1' : '0'}')"
                                    onmouseover="this.style.background='${color}';this.style.color='#fff';"
                                    onmouseout="this.style.background='#fff';this.style.color='${color}';"
                                    style="display:inline-flex;align-items:center;gap:6px;min-width:104px;justify-content:center;padding:5px 14px;border-radius:20px;border:1px solid ${color};background:#fff;color:${color};font-size:12px;font-weight:600;cursor:pointer;transition:all .18s ease;box-shadow:0 1px 2px rgba(16,24,40,.08);">
                                    <i class="fa ${icon}"></i> ${label}
                                </button>`;
                    }
                }] : [])
            ]
        });
        dataTableRef.current = $table;
        const detachTagCounts = attachTagCounts('godown', $table, tableElRef.current, setTagsEntity);
        return () => {
            detachTagCounts();
            $table.destroy();
        };
    }, []);

    
    const [val1, setVal1] = useState('');

    const deleteHubTable = async (hubid) => {
        handleShowSucess();
        setVal1(hubid);
    };

    const [modalState, setModalState] = useState(false);
    const handleShowSucess = () => {
        setModalState("modal-delete");

    };
    const handleShowGears = () => {
        setModalState("modal-delete");
    };
    const handleCloseGears = () => {
        setModalState("close");
    };
    const handleShowFailed = () => {
        setModalState("modal-two");
    };

    const handleClose = async () => {
        try {
            handleShowGears();
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/riceMillRoutes/deleteRiceMill`, {
                RiceMillID: val1
            });

            const msg = response1.data.message;
            console.log(msg, 'msg');
            if (msg && msg.toLowerCase().includes("cannot")) {
                notify.error("Cannot delete. This record is in use.");
                console.log("Cannot Delete");
            } else {
                console.log("Delete");
                notify.success("Deleted successfully");
            }

  
            //window.location.reload();
            setModalState("close");
            //pagination reload with out Window reload
            if (dataTableRef.current) {
                dataTableRef.current.ajax.reload(null, false);
            }
            handleCloseGears();
        } catch (e)
        {
            notify.error("Delete failed. Please try again.");
            handleCloseGears();
            console.log(e);
        }
    };

    const handleClose1 = async () => {
        setModalState("close");

    };
    return (
            <div>
            
                <Modal animation={false} show={modalState === "modal-delete"}>
                    <Modal.Header >
                        <Modal.Title><img src={ImgInfo} style={{height: '40px'}} alt="Info Logo" />  Message Box</Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="centerText}">
                            Are You Sure To Delete RiceMill ID <b><u>RiceMillID</u></b> <b>{val1}</b> Details
                        </div>            
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onClick={handleClose} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                        <Button onClick={handleClose1} autoFocus><i className="fa fa-window-close"></i> Close</Button>
                    </Modal.Footer>
                </Modal>

                <Modal animation={false} show={statusModal.type !== ""}>
                    <Modal.Header>
                        <Modal.Title>
                            <img src={statusModal.type === "error" ? ImgError : ImgInfo} style={{height: '40px'}} alt="Info Logo" />  Message Box
                        </Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="centerText">
                            {statusModal.type === "confirm" && (
                                <>Are you sure you want to <b>{statusModal.current === "1" ? "Disable" : "Enable"}</b> this Godown?</>
                            )}
                            {statusModal.type === "success" && (<b>{statusModal.message}</b>)}
                            {statusModal.type === "error" && (<>{statusModal.message}</>)}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        {statusModal.type === "confirm" ? (
                            <>
                                <Button onClick={confirmStatusChange} autoFocus><i className="fa fa-thumbs-up"></i> Yes</Button>
                                <Button onClick={closeStatusModal}><i className="fa fa-window-close"></i> Cancel</Button>
                            </>
                        ) : (
                            <Button onClick={closeStatusModal} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                        )}
                    </Modal.Footer>
                </Modal>
            
                <EntityTagsModal
                    entityType="godown"
                    entityLabel="Godown"
                    entity={tagsEntity}
                    canExport={can("FCI", "export")}
                    canPrint={can("FCI", "print")}
                    onClose={() => setTagsEntity(null)}
                />

                <Helmet>
                    <title>TCS Godowns</title>
            
                </Helmet>
            
                <div  id="layout-wrapper">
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
                                                    <li className="breadcrumb-item"><a href="">Godown</a></li>
                                                    <li className="breadcrumb-item active">Details (TCS)</li>
                                                </ol>
                                            </div>
            
                                        </div>
                                    </div>
                                </div>
            
            
                                <div className="row">
                                    <div className="col-12">
                                        <div className="card">
                                            <div className="card-body">
            
                                                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                                                    <h4 className="card-title mb-0">Godowns (TCS)</h4>
                                                    <div className="d-flex gap-2">
                                                        {can("FCI", "add") && <SyncRMGDButton onDone={refreshTable} />}
                                                        <Button type="button" variant="outline-primary" size="sm" onClick={refreshTable}>
                                                            <i className="fa fa-refresh me-1"></i> Refresh
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
            
            
            
                                <div className="row">
                                    <div className="col-12">
                                        <div className="card">
                                            <div className="card-body">
            
                                                <div className="table-responsive mt-4">
            
            
                                                    <table ref={tableElRef} id="datatable" className="table table-bordered dt-responsive nowrap w-100">
                                                        <thead>
                                                            <tr>
            
            
                                                                <th>ID</th>
                                                                <th>PCC Name</th>
                                                                <th>User ID</th>
                                                                <th>PCC Code</th>
                                                                <th className="text-center">Total Tags</th>
                                                                <th>Status</th>
                                                                {canUpdateStatus && <th className="text-center">Action</th>}
            
                                                            </tr>
            
                                                        </thead>
            
            
                                                        <tbody>
            
                                                        </tbody>
                                                    </table>
            
                                                </div>
            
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

export default TCSGodowns;