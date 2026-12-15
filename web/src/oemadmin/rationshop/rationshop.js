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
import { notify } from "../../common/notify.js";

import {titleCase, increaseErrorID}
from './../../common/functions.js';
function OEMRationshop() {
    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
    let CLIENT_ID = localStorage.getItem("USER_CLIENTID");

    let current_date = "";
    let current = new Date();

    const[date, setDate] = useState('');

    const tableElRef = useRef(null);     // HTML element
    const dataTableRef = useRef(null);
    

    const navigate = useNavigate();
    window.viewHub = (aid) => {
        navigate('/oemvrationshop', {state: {aid}});
    };

    window.editHub = (aid) => {
        navigate('/oemvrationshop', {state: {aid}});
    };


    window.deleteHub = (username, filename) => {
        handleShowSucess();
        setVal1(username);

    };

    useEffect(() => {
        $.fn.dataTable.ext.errMode = 'console';
        const $table = $(tableElRef.current).DataTable({
            processing: true,
            serverSide: true,
            paging: true,
            searching: true,
            responsive: true,
            ajax: {
                url: `http://${API_HOST}:${API_PORT}/rationShopRoutes/getPaginatedRationShop`,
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
                {data: 'RationShopID'},
                {data: 'RationShopName'},
                {data: 'StateName'},
                {data: 'CityName'},
                {data: 'MobileNo'},
                
                {
                    data: 'RationShopID',
                    render: function (data, type, row) {
                        if (!can("RationShop", "view")) return "";
                        return `<a href="javascript:void(0);" onclick="viewHub('${data}')" class="button is-small is-info" style="color: #27926b">
                                <i class="fa fa-list fa-2x"></i></a>`;
                    }
                },
                
                {
                    data: 'RationShopID',
                    render: function (data, type, row) {
                        if (!can("RationShop", "delete")) return "";
                        return `<a href="javascript:void(0);" onclick="deleteHub('${row.RationShopID}', '${row.RationShopName}')" class="button is-small is-info" style="color: red">
                                <i class="fa fa-trash fa-2x"></i></a>`;
                    }
                }
            ]
        });
        dataTableRef.current = $table;
        return () => {
            $table.destroy();
        };
    }, []);

    $(document).ready(function () {
        $.fn.dataTableExt.sErrMode = "console";
        $('#datatable').DataTable({
            'processing': true,
            responsive: true
        });
    });

    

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
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/rationShopRoutes/deleteRationShop`, {
                RationShopID: val1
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
                            Are You Sure To Delete Ration Shop ID <b><u>RationShopID</u></b> <b>{val1}</b> Details
                        </div>            
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onClick={handleClose} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                        <Button onClick={handleClose1} autoFocus><i className="fa fa-window-close"></i> Close</Button>
                    </Modal.Footer>
                </Modal>
            
                <Helmet>
                    <title>Ration Shops </title>
            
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
                                                    <li className="breadcrumb-item"><a href="">Ration Shop</a></li>
                                                    <li className="breadcrumb-item active">Details</li>
                                                </ol>
                                            </div>
            
                                        </div>
                                    </div>
                                </div>
            
            
                                <div className="row">
                                    <div className="col-12">
                                        <div className="card">
                                            <div className="card-body">
            
                                                <h4 className="card-title">Ration Shop
                                                    <div className="d-flex flex-wrap gap-2" style={{float: 'right'}}>
                                                        {can("RationShop", "add") ? (<Link to="/oemarationshop" className="btn btn-primary waves-effect btn-label waves-light"><i className="fa fa-plus label-icon"></i> Add</Link>) : null}                                
                                                    </div>                                
                                                </h4>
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
                                                                
                                                               
                                                                <th>Ration Shop ID</th>
                                                                <th>Ration Shop Name</th>
                                                                <th>State</th>
                                                                <th>City</th>
                                                                <th>MobileNo</th>
                                                                <th></th>
                                                                <th></th>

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

export default OEMRationshop;