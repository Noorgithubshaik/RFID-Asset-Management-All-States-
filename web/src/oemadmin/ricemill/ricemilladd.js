import React, { useState, useEffect, useRef }
from 'react';
import "../../assets/css/admin-page-theme.css";
import ReactDOM from 'react-dom/client';
import Helmet from 'react-helmet';
import { format } from 'date-fns';
import $ from 'jquery';
import Popper from 'popper.js';
import axios from "axios";
import { Link, useLocation, useNavigate  }
from "react-router-dom";
import Select from 'react-select'

import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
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
import {titleCase, increaseErrorID, aesKey, aesIv, aesOptions} from './../../common/functions.js';

import CryptoJS from "crypto-js";
import { notify } from "../../common/notify.js";
function OEMRicemillAdd() {

    let API_HOST = localStorage.getItem("API_HOST");
    let API_PORT = localStorage.getItem("API_PORT");
    let DATE_FORMAT = localStorage.getItem("DATE_FORMAT");
    let DAY_DATE_FORMAT = localStorage.getItem("DAY_DATE_FORMAT");
    let current_date = "";
    let current = new Date();
    let CLIENT_CLIENTID = localStorage.getItem("USER_CLIENTID") ? localStorage.getItem("USER_CLIENTID") : "";

    const userNameLog = (localStorage.getItem("USER_USERNAME"));
    const adminRoleLog = (localStorage.getItem("USER_ADMINID"));

    const history = useNavigate();
    const [stateTable, setState] = useState([]);
    const [cityTable, setCity] = useState([]);
    /*
     <Select
     className="custom-select"
     options={optionsManger}
     ref={inputAIRef}
     tabIndex="13"
     value={optionsManger.find(option => option.value === adminID)}
     placeholder="Hub Manager"
     onChange={(selectedOption) => setAdminID(selectedOption.value || '')}
     />
     
     */
    //Client table

    const [hubID, setHubID] = useState('');
    const [adminID, setAdminID] = useState('');
    const [userName, setUserName] = useState('');
    const [password, setPassword] = useState('');
    const [confPassword, setConfPassword] = useState('');
    const [mobileNo, setMobileNo] = useState('');
    const [emailAddress, setEmailAddress] = useState('');
    const [millName, setMillName] = useState('');
    const [hubShortName, setHubShortName] = useState('');
    const [addressL1, setAddressL1] = useState('');
    const [addressL2, setAddressL2] = useState('');
    const [addressL3, setAddressL3] = useState('');
    const [stateCode, setStateCode] = useState('');
    const [cityCode, setCityCode] = useState('');
    const [addedBy, setAddedBy] = useState('');
    const [addedOn, setAddedOn] = useState('');
    const [openTime, setOpenTime] = useState('');
 

    const [errAdminID, setErrAdminID] = useState('');
    const [errHubID, setErrHubID] = useState('');
    const [errUserName, setErrUserName] = useState('');
    const [errPassword, setErrPassword] = useState('');
    const [errConfPassword, setErrConfPassword] = useState('');
    const [errMobileNo, setErrMobileNo] = useState('');
    const [errEmailAddress, setErrEmailAddress] = useState('');
    const [errMillName, setErrMillName] = useState('');
    const [errHubShortName, setErrHubShortName] = useState('');
    const [errAddress, setErrAddress] = useState('');
    const [errStateCode, setErrStateCode] = useState('');
    const [errCityCode, setErrCityCode] = useState('');

    const [errGSTNo, setErrGSTNo] = useState('');

    const inputAIRef = useRef();
    const inputHNRef = useRef();
    const inputHSRef = useRef();
    const inputUNRef = useRef();
    const inputPsRef = useRef();
    const inputCPsRef = useRef();
    const inputMNRef = useRef();
    const inputLARef = useRef();
    const inputLORef = useRef();
    const inputLURLRef = useRef();
    const inputEARef = useRef();
    const inputSCRef = useRef();
    const inputADDRef = useRef();
    const inputCCRef = useRef();
    const inputSTRef = useRef();
    const inputONRef = useRef();
    const inputCNRef = useRef();

    const inputGSRef = useRef();

    const[date, setDate] = useState('');
    useEffect(() => {
        current_date = (format(new Date(), DAY_DATE_FORMAT));
        setDate(current_date);
        getStateTable();
        getManagerTable();
        getPartialMangerTable();
        const interval = setInterval(() => {
            current_date = (format(new Date(), DAY_DATE_FORMAT));
            setDate(current_date);
        }, 1000);
        return () => clearInterval(interval);
    }, []);
    const [passwordShown, setPasswordShown] = useState(false);
    // Password toggle handler
    const togglePassword = (e) => {
        // When the handler is invoked
        // inverse the boolean state of passwordShown
        e.preventDefault();
        setPasswordShown(!passwordShown);
    };
    const strCompare = (str1, str2) => {
        return str1 === str2;
    };
    const ComparePasswords = e => {
        e.preventDefault();
        setConfPassword(e.target.value);
    };
    //state table
    const getStateTable = async () => {
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/stateRoutes/getAllState`);
            setState(response.data);
        } catch (ex) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: ex.message,
                FormName: "OEMHubAdd",
                FunctionName: "getStateTable",
                Added_On: current
            });
            console.log(ex);
        }
    };


    const [optionsManger, setOptionsManager] = useState([]);
    const getPartialMangerTable = async () => {
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/adminRoutes/getAllActiveAdmin`);
            // Map efficiently without modifying an external array
            const managerOptions = response.data.map(managerst => ({
                    value: `${managerst.AdminID}`,
                    label: `${managerst.UserRole} - ${managerst.FirstName}`
                }));
            setOptionsManager(managerOptions); // Update state once
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "getPartialMangerTable",
                Added_On: current
            });
            console.log(e);
        }
    };

    const [managerTable, setManager] = useState([]);
    const getManagerTable = async () => {
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/adminRoutes/getAllActiveAdmin`);
            setManager(response.data);
        } catch (ex) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: ex.message,
                FormName: "OEMHubAdd",
                FunctionName: "getManagerTable",
                Added_On: current
            });
            console.log(ex);
        }
    };

    const checkUsername = async (e) => {
        setUserName(e.target.value);
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/riceMillRoutes/checkUsername/${e.target.value}`);
            if (response.data.Res === "Yes") {
                notify.warning("UserName already Existed !! Please Enter Another UserName");
                inputUNRef.current.focus();
                setUserName("");
            }
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "checkUsername",
                Added_On: current
            });
            console.log(e);
        }
    };

    const checkMobileNo = async (e) => {
        setMobileNo(e.target.value);
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/riceMillRoutes/checkMobileNo/${e.target.value}`);
            if (response.data.Res === "Yes") {
                notify.warning("Mobile No already Existed !! Please Enter Another Mobile No");
                inputMNRef.current.focus();
                setMobileNo("");
            }
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "checkMobileNo",
                Added_On: current
            });
            console.log(e);
        }
    };

    const checkHubName = async (e) => {
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/hubsRoutes/checkShortName/${e.target.value}`);
            if (response.data.Res === "Yes") {
                notify.warning("Hub Name already Existed !! Please Enter Another Hub Name");
                inputHNRef.current.focus();
                setHubShortName("");
            }
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "checkShortName",
                Added_On: current
            });
            console.log(e);
        }
    };

    const checkShortName = async (e) => {
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/hubsRoutes/checkShortName/${e.target.value}`);
            if (response.data.Res === "Yes") {
                notify.warning("Short Name already Existed !! Please Enter Another Short Name");
                inputHSRef.current.focus();
                setHubShortName("");
            }
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "checkShortName",
                Added_On: current
            });
            console.log(e);
        }
    };

    const checkEmailAddress = async (e) => {
        setEmailAddress(e.target.value);
        try {
            const response = await axios.get(`http://${API_HOST}:${API_PORT}/riceMillRoutes/checkEmailAddress/${e.target.value}`);
            if (response.data.Res === "Yes") {
                notify.warning("Email Address already Existed !! Please Enter Another Email Address");
                inputEARef.current.focus();
                setEmailAddress("");
            }
        } catch (e) {
            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: e.message,
                FormName: "OEMHubAdd",
                FunctionName: "checkEmailAddress",
                Added_On: current
            });
            console.log(e);
        }
    };
    //city table
    const getCityTable = async (sCode) => {
        if (sCode === "") {
        } else {
            try {
                cityTable.length = 0;
                const response = await axios.get(`http://${API_HOST}:${API_PORT}/cityRoutes/getCityByStateCode/${sCode}`);
                setCity(response.data);
            } catch (ex) {
                const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                    ErrorMessage: ex.message,
                    FormName: "OEMHubAdd",
                    FunctionName: "getCityTable",
                    Added_On: current
                });
                console.log(ex);
            }
        }
    };
    const onClickHandler = e => {
        e.preventDefault();
        try {
            //setStateCode(e.target.value);
            getCityTable(e.target.value);
        } catch (e) {
            //console.log(e);
        }
    };
    const addHubs = async (e) => {
        e.preventDefault();
        var pattern = new RegExp(/^(("[\w-\s]+")|([\w-]+(?:\.[\w-]+)*)|("[\w-\s]+")([\w-]+(?:\.[\w-]+)*))(@((?:[\w-]+\.)*\w[\w-]{0,66})\.([a-z]{2,6}(?:\.[a-z]{2})?)$)|(@\[?((25[0-5]\.|2[0-4][0-9]\.|1[0-9]{2}\.|[0-9]{1,2}\.))((25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\.){2}(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[0-9]{1,2})\]?$)/i);
        if (millName === "")
        {
            inputHNRef.current.focus();
            setErrMillName("Please Enter The Mill Name");
        } else if (mobileNo === "")
        {
            inputMNRef.current.focus();
            setErrAdminID("");
            setErrMillName("");
            setErrHubShortName("");
            setErrMobileNo("Please Enter The Mobile No");
        } else if (mobileNo.length < 10)
        {
            inputMNRef.current.focus();
            setErrAdminID("");
            setErrMillName("");
            setErrHubShortName("");
            setErrMobileNo("Mobile No Length should be Minimum 10 Characters");
        } else if (addressL1 === "")
        {
            inputADDRef.current.focus();
            setErrAdminID("");
            setErrMillName("");
            setErrMobileNo("");
            setErrEmailAddress("");
            setErrHubShortName("");
            setErrAddress("Please Enter The Hub Address");
        } else if (stateCode === "")
        {
            inputSCRef.current.focus();
            setErrAdminID("");
            setErrMillName("");
            setErrMobileNo("");
            setErrEmailAddress("");
            setErrAddress("");
            setErrStateCode("Please Select The State");
        } else if (cityCode === "")
        {
            inputCCRef.current.focus();
            setErrAdminID("");
            setErrMillName("");
            setErrMobileNo("");
            setErrEmailAddress("");
            setErrAddress("");
            setErrStateCode("");
            setErrHubShortName("");
            setErrCityCode("Please Select The City");
        } else {
            setErrMillName("");
            setErrMobileNo("");
            setErrEmailAddress("");
            setErrAddress("");
            setErrStateCode("");
            setErrCityCode("");
            getMaxHubID();
        }
    };

    const getMaxHubID = async () => {
        handleShowGears();

        //console.log(encryptPass);
        try {
            //console.log(encryptPass);

            const response1 = await axios.post(`http://${API_HOST}:${API_PORT}/riceMillRoutes`, {
                'MobileNo': mobileNo,
                'EmailAddress': emailAddress,
                'RiceMillName': titleCase(millName),
                'AddressL1': titleCase(addressL1),
                'AddressL2': titleCase(addressL2),
                'AddressL3': titleCase(addressL3),
                'StateCode': stateCode,
                'CityCode': cityCode,
                'Added_On': current,
                'Added_By': adminRoleLog
            });


            handleCloseGears();
            if (response1.data.message === "Created")
            {
                setHubID(response1.data.riceMillID);
                handleShowSucess();
            } else {
                handleShowFailed();
            }
        } catch (ex) {
            handleCloseGears();
            notify.error("Saving failed. Please try again.");
            axios.post(`http://${API_HOST}:${API_PORT}/errorRoutes`, {
                ErrorMessage: ex.message,
                FormName: "OEMHubAdd",
                FunctionName: "getMaxHubID",
                Added_On: current
            }).catch(() => {});
            console.log(ex);
        }
    };
    let tempID = "";
    const increaseID = (val) =>
    {
        console.log(val);
        val = val.substr(6, 5);
        //C240200001
        val = Number(val) + 1;
        if (val < 10)
        {
            val = ("00" + val);
        } else if (val < 1000)
        {
            val = ("0" + val);
        } else
        {
            val = ("" + val);
        }
        tempID = "C" + format(new Date(), 'yy') + format(new Date(), 'MM') + val;
        setClientID(tempID);
    };
    const [modalState, setModalState] = useState(false);
    const handleShowSucess = () => {
        setModalState("modal-one");
    };
    const handleShowGears = () => {
        setModalState("modal-gears");
    };
    const handleCloseGears = () => {
        setModalState("close");
    };
    const handleShowFailed = () => {
        setModalState("modal-two");
    };
    const handleClose = () => {
        //window.location.reload(false);
      history("/oemricemills");
        setModalState("close");
    };
    return (
            <div>
            
                <Modal animation={false} className="centerModal" show={modalState === "modal-gears"}>
            
                    <Modal.Body className="opacityBg"  >
                        <div className="row g-0">
                            <div className="col-xl-6">
                                <div className="spinner">
                                    <img src={Gears} style={{height: '100px'}} alt="Info Logo" /> 
                                </div>
                            </div>
                            <div className="col-xl-6">
                                <h4 className="mb-3"><span className="text-primary">Fleet Management</span></h4>
                                <div>
                                    Please Wait Loading....
                                </div>
                            </div>
            
                        </div>
                    </Modal.Body>
            
                </Modal>
            
                <Modal animation={false} show={modalState === "modal-one"}>
                    <Modal.Header >
                        <Modal.Title><img src={ImgInfo} style={{height: '40px'}} alt="Info Logo" />  Message Box</Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="centerText}">
                            <b><u>Ricemilladd</u></b> <b>{hubID}</b> Details Saved Successfully
                        </div>
            
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onClick={handleClose} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                    </Modal.Footer>
                </Modal>
            
                <Modal animation={false} show={modalState === "modal-two"}>
                    <Modal.Header >
                        <Modal.Title><img src={ImgError} style={{height: '40px'}} alt="Error Logo" />  Message Box</Modal.Title>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="centerText}">
                            <b><u>Ricemilladd</u></b> <b>{}</b> Details Saving  Failed
                        </div>
            
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onClick={handleClose} autoFocus><i className="fa fa-thumbs-up"></i> Ok</Button>
                    </Modal.Footer>
                </Modal>
            
                <Helmet>
                    <title>Add RiceMill</title>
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
                                                    <li className="breadcrumb-item"><a href="">Ricemill</a></li>
                                                    <li className="breadcrumb-item active">Ricemill [Add]</li>
                                                </ol>
                                            </div>
            
                                        </div>
                                    </div>
                                </div>
            
                                <form onSubmit={addHubs} autoComplete="off">
                                    <div className="row">
                                        <div className="col-xl-6">
                                            <div className="card">
                                                <div className="card-body">
                                                    <h4 className="card-title mb-4">Ricemill Details</h4>
            
            
            
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-8 col-form-label">Mill Name <span style={{color: 'red'}}>*</span></label>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-user"></i></div>
                                                            <input ref={inputHNRef} value={millName || ""} onChange={(e) => setMillName(e.target.value)}
            
                                                                   tabIndex="2" type="text" className="form-control titleCase" placeholder="Enter Mill Name"/>
                                                        </div>
                                                        <small className="form-text errorText">{errMillName}</small>
                                                    </div>
            
            
            
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-4 col-form-label">Mobile Number <span style={{color: 'red'}}>*</span></label>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-mobile"></i></div>
                                                            <input onKeyPress={(event) => {
                                                                    if (!/[0-9]/.test(event.key)) {
                                                                        event.preventDefault();
                                                                    }
                                                                       }} ref={inputMNRef} maxLength="10" value={mobileNo || ""} onChange={checkMobileNo} 
                                                                   tabIndex="4" type="text" className="form-control"  placeholder="Enter Mobile Number"/>
                                                        </div>
                                                        <small className="form-text errorText">{errMobileNo}</small>
                                                    </div>
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-4 col-form-label">Email Address</label>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-at"></i></div>
                                                            <input ref={inputEARef} value={emailAddress || ""} onChange={checkEmailAddress} 
                                                                   tabIndex="5" type="text" className="form-control"  placeholder="Enter Email Address"/>
                                                        </div>
                                                        <small className="form-text errorText">{errEmailAddress}</small>
                                                    </div>
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-8 col-form-label">Address <span style={{color: 'red'}}>*</span></label>
            
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-address-card"></i></div>
                                                            <input ref={inputADDRef} value={addressL1 || ""} onChange={(e) => setAddressL1(e.target.value)}
                                                                   tabIndex="6" type="text" className="form-control titleCase" placeholder="Enter Line One Address" />
                                                        </div>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-address-card"></i></div>
                                                            <input value={addressL2 || ""} onChange={(e) => setAddressL2(e.target.value)}
                                                                   tabIndex="7" type="text" className="form-control titleCase" placeholder="Enter Line Two Address" />
                                                        </div>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-address-card"></i></div>
                                                            <input  value={addressL3 || ""} onChange={(e) => setAddressL3(e.target.value)}
                                                                    tabIndex="8" type="text" className="form-control titleCase" placeholder="Enter Line Three Address" />
                                                        </div>
                                                        <small className="form-text errorText">{errAddress}</small>
                                                    </div>
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-8 col-form-label">State <span style={{color: 'red'}}>*</span></label>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-map"></i></div>
                                                            <select ref={inputSCRef } onBlur ={ onClickHandler } value={stateCode || ""} onChange={ (e) => setStateCode(e.target.value)}
                                                                    tabIndex="9" placeholder="State Name" className="form-control">
                                                                <option value="">Select</option>
            
                                                                { stateTable.map((statest, index) => {
                                                                        return(
                                <option key={index} value={ statest.StateCode }>{ statest.StateName }</option>
                                                                                );
                                                                    }
                                                                    )}
                                                            </select>
                                                        </div>
                                                        <small className="form-text errorText">{errStateCode}</small>
                                                    </div>
            
                                                    <div className="row mb-4">
                                                        <label className="col-sm-8 col-form-label">City <span style={{color: 'red'}}>*</span></label>
                                                        <div className="input-group">
                                                            <div className="input-group-text"><i className="fa fa-map-pin"></i></div>
                                                            <select ref={inputCCRef} tabIndex="10" value={cityCode || ""} onChange={ (e) => setCityCode(e.target.value)}
                                                                    placeholder="User Name" className="form-control">
            
                                                                <option value="">Select</option>
                                                                { cityTable.map((cityst, index) => {
                                                                        return(
                                <option key={index} value={ cityst.CityCode }>{ cityst.CityName }</option>
                                                                                );
                                                                    }
                                                                    )}
                                                            </select>
                                                        </div>
                                                        <small className="form-text errorText">{errCityCode}</small>
                                                    </div>
            
                                                    <div className="row justify-content-end">
                                                        <div className="col-sm-9">
                                                            <div>
                                                                <button type="submit" tabIndex="17" className="btn btn-primary w-md">Save</button>
                                                            </div>
                                                        </div>
                                                    </div>
            
            
            
                                                </div>
                                            </div>
                                        </div>
            
            
            
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="rightbar-overlay"></div>
            </div>
            );
}

export default OEMRicemillAdd;