// To run this script, you can execute it in the browser console 
// or set up a Node script with Firebase Admin.
// For simplicity, here's the data structure you should add to your "subscription_plans" collection.

const plans = {
    lite: {
        name: "Lite",
        prices: {
            "monthly": 999,
            "quarterly": 2499,
            "half-yearly": 3999,
            "yearly": 5999,
        },
        features: [
            "Unlimited Tables & Orders",
            "Custom Branded QR Menu",
            "Real-Time Live Order Tracking",
            "Standard Menu Management",
            "Integrated GST Billing"
        ]
    },
    pro: {
        name: "Pro",
        prices: {
            "monthly": 2499,
            "quarterly": 6499,
            "half-yearly": 10499,
            "yearly": 14999,
        },
        features: [
            "Everything in Lite, plus:",
            "AI Concierge (TasteBot)",
            "AI Business Insights (Gemini)",
            "Advanced Revenue Analytics",
            "Priority WhatsApp Support"
        ]
    }
};

/*
import { doc, setDoc } from "firebase/firestore";
import { db } from "./src/firebase";

async function seedPlans() {
    await setDoc(doc(db, "subscription_plans", "lite"), plans.lite);
    await setDoc(doc(db, "subscription_plans", "pro"), plans.pro);
    console.log("Plans seeded successfully!");
}
seedPlans();
*/
