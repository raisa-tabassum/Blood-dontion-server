const express = require("express");
const cors = require("cors");
const app = express();

require("dotenv").config();

const port = process.env.PORT || 3000;

// ServiceAccount
const admin = require("firebase-admin");

// const serviceAccount = require("./blood-donation-app-firebase-adminsdk.json");
// const serviceAccount = require("./firebase-admin-key.json");

const decoded = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf8",
);
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// middleware
app.use(express.json());
app.use(cors());

const verifyFBToken = async (req, res, next) => {
  const token = req.headers.authorization;

  if (!token) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  try {
    const idToken = token.split(" ")[1];

    const decoded = await admin.auth().verifyIdToken(idToken);

    req.decoded_email = decoded.email;

    next();
  } catch (err) {
    return res.status(401).send({ message: "unauthorized access" });
  }
};

const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const uri = `mongodb://${process.env.DB_USER}:${process.env.DB_PASS}@ac-h9xr8sg-shard-00-00.wsasknz.mongodb.net:27017,ac-h9xr8sg-shard-00-01.wsasknz.mongodb.net:27017,ac-h9xr8sg-shard-00-02.wsasknz.mongodb.net:27017/?ssl=true&replicaSet=atlas-jjlin3-shard-0&authSource=admin&appName=Cluster0`;
// const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.wsasknz.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();
    // **comment before vercel deploy**
    console.log("Successfully connected to MongoDB!");

    const db = client.db("blood_donation_db");
    const usersCollection = db.collection("users");
    const donationRequestsCollection = db.collection("donationRequests");
    const fundingsCollection = db.collection("fundings");

    // middle admin before allowing admin activity
    const verifyAdmin = async (req, res, next) => {
      const email = req.decoded_email;
      const query = { email };
      const user = await usersCollection.findOne(query);
      if (!user || user.role !== "admin") {
        return res.status(403).send({ message: "forbidden access" });
      }
      next();
    };

    // users
    // call after register page submit
    app.post("/users", async (req, res) => {
      const user = req.body;
      const existingUser = await usersCollection.findOne({
        email: user.email,
      });
      if (existingUser) {
        return res.send({
          message: "user already exists",
        });
      }
      user.role = "donor";
      user.status = "active";
      user.createdAt = new Date();
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    // Admin All Users page
    app.get("/users", verifyFBToken, verifyAdmin, async (req, res) => {
      const status = req.query.status;
      const query = {};
      if (status) {
        query.status = status;
      }
      const result = await usersCollection.find(query).toArray();
      res.send(result);
    });

    // profile page
    app.get("/users/:email", async (req, res) => {
      const email = req.params.email;
      const result = await usersCollection.findOne({
        email,
      });
      res.send(result);
    });

    // profile Update Button
    app.patch("/users/:id", async (req, res) => {
      const id = req.params.id;
      const data = req.body;
      const query = {
        _id: new ObjectId(id),
      };
      const updatedDoc = {
        $set: {
          name: data.name,
          avatar: data.avatar,
          bloodGroup: data.bloodGroup,
          district: data.district,
          upazila: data.upazila,
        },
      };
      const result = await usersCollection.updateOne(query, updatedDoc);
      res.send(result);
    });

    app.patch(
      "/users/:id/role",
      verifyFBToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const roleInfo = req.body;
        const query = { _id: new ObjectId(id) };
        const updatedDoc = {
          $set: {
            role: roleInfo.role,
          },
        };
        const result = await usersCollection.updateOne(query, updatedDoc);
        res.send(result);
      },
    );

    app.patch(
      "/users/:id/status",
      verifyFBToken,
      verifyAdmin,
      async (req, res) => {
        const id = req.params.id;
        const { status } = req.body;
        const query = {
          _id: new ObjectId(id),
        };
        const updatedDoc = {
          $set: {
            status,
          },
        };
        const result = await usersCollection.updateOne(query, updatedDoc);
        res.send(result);
      },
    );

    app.get("/users/:email/role", verifyFBToken, async (req, res) => {
      const email = req.params.email;
      const query = { email };
      const user = await usersCollection.findOne(query);
      res.send({ role: user?.role || "user" });
    });

    // Send a ping to confirm a successful connection
    //     await client.db("admin").command({ ping: 1 });
    //     console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Blood Donation Server Running");
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
