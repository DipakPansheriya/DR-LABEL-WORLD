const { initializeApp } = require('firebase/app');
const { getFirestore, collection, getDocs } = require('firebase/firestore');

const firebaseConfig = {
    apiKey: "AIzaSyBLgMumHxQ4F77ApCgfW3g_JnWPxSfiPGU",
    authDomain: "best-label-hub.firebaseapp.com",
    projectId: "best-label-hub",
    storageBucket: "best-label-hub.firebasestorage.app",
    messagingSenderId: "910167135247",
    appId: "1:910167135247:web:7f383a50277abbbdf5ff7a",
    measurementId: "G-2PR2WCTQ3N"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function run() {
    try {
        console.log("Fetching CompanyList...");
        const companySnapshot = await getDocs(collection(db, "CompanyList"));
        companySnapshot.forEach(async (companyDoc) => {
            console.log(`Company UID: ${companyDoc.id}, Name: ${companyDoc.data().companyName || companyDoc.data().firstName}`);
            const firmSnapshot = await getDocs(collection(db, "CompanyList", companyDoc.id, "FirmList"));
            firmSnapshot.forEach((firmDoc) => {
                console.log(`  Firm: ${firmDoc.id}, Header: ${firmDoc.data().header}, GSTNo: ${firmDoc.data().GSTNo}`);
            });
        });
    } catch (error) {
        console.error("Error fetching data:", error);
    }
}

run();
