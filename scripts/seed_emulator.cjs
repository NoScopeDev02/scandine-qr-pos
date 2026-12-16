process.env.FIRESTORE_EMULATOR_HOST = "localhost:8080";
const admin = require("../functions/node_modules/firebase-admin");

admin.initializeApp({
    projectId: "scandine-app"
});

const db = admin.firestore();

async function seed() {
    console.log("Seeding Firestore Emulator via firebase-admin (CJS)...");
    try {
        const restaurantRef = db.collection("restaurants").doc("dominos");
        await restaurantRef.set({
            slug: "dominos",
            name: "Dominos Pizza",
            tables: {
                "3": {
                    name: "Table 3",
                    status: "active"
                }
            }
        });
        console.log("✅ Successfully seeded 'dominos' with table 3 in the Firestore Emulator!");
    } catch (e) {
        console.error("❌ Failed to seed:", e.message);
    }
}

seed();
