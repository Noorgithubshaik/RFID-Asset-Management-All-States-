import React, {useState, useEffect} from 'react';
import {Modal, ModalHeader, ModalBody, ModalFooter} from 'reactstrap';
import { Link, useLocation, useNavigate  }
from "react-router-dom";

function IdleMonitor()
{
    //Modal
    const [idleModal, setIdleModal] = useState(false);

    //const adminRoleLog = (localStorage.getItem("FleetAdminRole"));
    let ADMIN_LOGIN = (localStorage.getItem("ADMIN_LOGIN"));
    let USER_HUB = localStorage.getItem("HUB_LOGIN");
    let USER_CLIENTID = localStorage.getItem("USER_CLIENTID");

    let idleTimeout = 1000 * 60 * 10;  //1 minute
    let idleLogout = 1000 * 60 * 10; //2 Minutes
    let idleEvent;
    let idleLogoutEvent;

    /**
     * Add any other events listeners here
     */
    const events = [
        'mousemove',
        'click',
        'keypress'
    ];


    /**
     * <IdleMonitor/>
     * @method sessionTimeout
     * This function is called with each event listener to set a timeout or clear a timeout.
     */
    const sessionTimeout = () =>
    {
        if (!!idleEvent)
            clearTimeout(idleEvent);
        if (!!idleLogoutEvent)
            clearTimeout(idleLogoutEvent);

        idleEvent = setTimeout(() => setIdleModal(true), idleTimeout); //show session warning modal.
        idleLogoutEvent = setTimeout(() => logOut, idleLogout); //Call logged out on session expire.
    };

    /**
     * @method extendSession
     * This function will extend current user session.
     */
    const extendSession = () =>
    {
        console.log('user wants to stay logged in');
    };


    /**
     * @method logOut
     * This function will destroy current user session.
     */
    const history = useNavigate();
    const logOut = () =>
    {


        if (USER_HUB === "YES") {
            history('/hublogout');
        } else if (ADMIN_LOGIN === "YES") {
            history('/oemlogout');
        } else if (USER_CLIENTID) {
            history('/clients');
        }

    };

    useEffect(() =>
    {
        for (let e in events)
        {
            window.addEventListener(events[e], sessionTimeout);
        }

        return () =>
        {
            for (let e in events)
            {
                window.removeEventListener(events[e], sessionTimeout);
            }
        };
    }, []);


    return (
            <Modal isOpen={idleModal} backdrop="static" keyboard={false}>
                <ModalHeader>
                    Fleet Management<br />
                    Session expire warning
                </ModalHeader>
            
                <ModalBody>
                    Session Expired
                </ModalBody>
            
                <ModalFooter>
                    <button
                        className="btn btn-info" onClick={() => logOut()}>
                        Logout
                    </button>
                </ModalFooter>
            </Modal>
            );

}

export default IdleMonitor;