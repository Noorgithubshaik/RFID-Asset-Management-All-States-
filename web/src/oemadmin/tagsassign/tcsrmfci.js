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
import TopMenu from  './../../includes/oemadmin/topbar.js';

import ImgError from './../../images/error.png';
import ImgInfo from './../../images/info.png';
import Gears from './../../images/gears.gif';
import { notify } from "../../common/notify.js";

import {titleCase, increaseErrorID}
from './../../common/functions.js';
function TCSFci() {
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
        navigate('/oemvfci', {state: {aid}});
    };

    window.editHub = (aid) => {
        navigate('/oemehubs', {state: {aid}});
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
                url: `http://${API_HOST}:${API_PORT}/tcsDownCMRRoutes/getPaginatedFCIs`,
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
                {data: 'no_of_bags'},
                {data: 'commodity_id'},
                {data: 'godown_id'},
                {data: 'vehicle_no'},
                {data: 'cmr_transaction_id'},
                {data: 'season'},
                {data: 'district_id'},
                
                {
                    data: 'modified_date',
                    render: function (data) {

                        if (!data)
                            return '';

                        // Replace T with space and remove milliseconds/Z if present
                        const cleaned = data
                                .replace('T', ' ')
                                .replace('Z', '')
                                .split('.')[0];

                        const [datePart, timePart] = cleaned.split(' ');

                        if (!datePart || !timePart)
                            return data;

                        const [year, month, day] = datePart.split('-');
                        const [hour, minute, second] = timePart.split(':');

                        const date = new Date(
                                Number(year),
                                Number(month) - 1,
                                Number(day),
                                Number(hour),
                                Number(minute),
                                Number(second)
                                );

                        const formattedDay = String(date.getDate()).padStart(2, '0');
                        const formattedMonth = String(date.getMonth() + 1).padStart(2, '0');
                        const formattedYear = date.getFullYear();

                        const formattedHours = String(date.getHours() % 12 || 12).padStart(2, '0');
                        const formattedMinutes = String(date.getMinutes()).padStart(2, '0');
                        const formattedSeconds = String(date.getSeconds()).padStart(2, '0');

                        const ampm = date.getHours() >= 12 ? 'PM' : 'AM';

                        return `${formattedDay}-${formattedMonth}-${formattedYear} ${formattedHours}:${formattedMinutes}:${formattedSeconds} ${ampm}`;
                    }
                },
                {data: 'quantity_quintals'},
                {data: 'uan_number'},
                {data: 'miller_id'},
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
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/fciRoutes/deleteFCI`, {
                FCIID: val1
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
                            Are You Sure To Delete Fci <b><u>Fci ID </u></b> <b>{val1}</b> Details
                        </div>            
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onClick={handleClose} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                        <Button onClick={handleClose1} autoFocus><i className="fa fa-window-close"></i> Close</Button>
                    </Modal.Footer>
                </Modal>
            
                <Helmet>
                    <title>TCS FCis </title>
            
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
                                                    <li className="breadcrumb-item"><a href="">Fci</a></li>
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
            
                                                <h4 className="card-title">TCS FCI</h4>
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
                                                                <th>Bags</th>
                                                                <th>Commodity</th>
                                                                <th>Godown ID</th>
                                                                <th>Vehicle No</th>
                                                                <th>CMR Transaction ID</th>
                                                                <th>Season</th>
                                                                <th>District</th>
                                                                <th>Date</th>
                                                                <th>Quantity</th>
                                                                <th>UAN</th>
                                                                <th>Miller</th>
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

export default TCSFci;
