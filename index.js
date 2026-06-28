const express = require("express");
const cors = require("cors");
const app = express();

require("dotenv").config();
const stripe = require("stripe")(process.env.STRIPE_SECRET);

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

    const verifyActiveUser = async (req, res, next) => {
      const email = req.decoded_email;
      const user = await usersCollection.findOne({ email });
      if (user.status === "blocked") {
        return res.status(403).send({
          message: "blocked user",
        });
      }
      next();
    };

    // Admin All Users page
    app.get("/users", verifyFBToken, verifyAdmin, async (req, res) => {
      const status = req.query.status;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 6;
      const skip = (page - 1) * limit;

      const query = {};

      if (status) {
        query.status = status;
      }

      const total = await usersCollection.countDocuments(query);

      const users = await usersCollection
        .find(query)
        .skip(skip)
        .limit(limit)
        .toArray();

      res.send({
        users,
        totalPages: Math.ceil(total / limit),
      });
    });

    // All Users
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

    // profile page
    app.get("/users/:email", verifyFBToken, async (req, res) => {
      const email = req.params.email;
      const result = await usersCollection.findOne({
        email,
      });
      res.send(result);
    });

    // profile Update Button
    app.patch("/users/:id", verifyFBToken, async (req, res) => {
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
      res.send({ role: user?.role });
    });

    // Create Donation Requests
    app.post(
      "/donation-requests",
      verifyFBToken,
      verifyActiveUser,
      async (req, res) => {
        const request = req.body;

        request.requesterEmail = req.decoded_email;
        request.requestStatus = "pending";
        request.createdAt = new Date();

        const result = await donationRequestsCollection.insertOne(request);
        res.send(result);
      },
    );

    // My Donation Requests
    app.get(
      "/my-donation-requests",
      verifyFBToken,
      verifyActiveUser,
      async (req, res) => {
        const email = req.decoded_email;
        const status = req.query.status;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 6;
        const skip = (page - 1) * limit;

        const query = {
          requesterEmail: email,
        };

        if (status && status !== "all") {
          query.requestStatus = status;
        }

        const total = await donationRequestsCollection.countDocuments(query);

        const requests = await donationRequestsCollection
          .find(query)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({
          requests,
          totalPages: Math.ceil(total / limit),
        });
      },
    );

    // Donation Requests
    app.get("/donation-requests", async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 6;
      const skip = (page - 1) * limit;

      const query = { requestStatus: "pending" };

      const total = await donationRequestsCollection.countDocuments(query);

      const requests = await donationRequestsCollection
        .find(query)
        .skip(skip)
        .limit(limit)
        .toArray();

      res.send({
        requests,
        totalPages: Math.ceil(total / limit),
      });
    });

    app.get("/donation-requests/:id", async (req, res) => {
      const id = req.params.id;

      const result = await donationRequestsCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    // update(edit) donation request
    app.patch(
      "/donation-requests/:id",
      verifyFBToken,
      verifyActiveUser,
      async (req, res) => {
        const id = req.params.id;
        const data = req.body;

        const result = await donationRequestsCollection.updateOne(
          {
            _id: new ObjectId(id),
            requesterEmail: req.decoded_email,
          },
          {
            $set: {
              recipientName: data.recipientName,
              district: data.district,
              upazila: data.upazila,
              hospitalName: data.hospitalName,
              fullAddress: data.fullAddress,
              bloodGroup: data.bloodGroup,
              donationDate: data.donationDate,
              donationTime: data.donationTime,
              requestMessage: data.requestMessage,
            },
          },
        );

        res.send(result);
      },
    );

    // delete
    app.delete("/donation-requests/:id", verifyFBToken, async (req, res) => {
      const id = req.params.id;

      const result = await donationRequestsCollection.deleteOne({
        _id: new ObjectId(id),
        requesterEmail: req.decoded_email,
      });
      res.send(result);
    });

    // status Update
    app.patch(
      "/donation-requests/status/:id",
      verifyFBToken,
      verifyActiveUser,
      async (req, res) => {
        const id = req.params.id;
        const { status } = req.body;

        const result = await donationRequestsCollection.updateOne(
          {
            _id: new ObjectId(id),
            requesterEmail: req.decoded_email,
          },
          {
            $set: {
              requestStatus: status,
            },
          },
        );
        res.send(result);
      },
    );

    // donate
    app.patch(
      "/donation-requests/donate/:id",
      verifyFBToken,
      verifyActiveUser,
      async (req, res) => {
        const id = req.params.id;
        const email = req.decoded_email;
        const donor = await usersCollection.findOne({
          email,
        });

        const result = await donationRequestsCollection.updateOne(
          {
            _id: new ObjectId(id),
            requestStatus: "pending",
          },
          {
            $set: {
              requestStatus: "inprogress",
              donorName: donor.name,
              donorEmail: donor.email,
            },
          },
        );
        res.send(result);
      },
    );

    // All Donation Requests
    app.get("/all-blood-donation-request", verifyFBToken, async (req, res) => {
      const status = req.query.status;
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 6;
      const skip = (page - 1) * limit;

      const query = {};

      if (status && status !== "all") {
        query.requestStatus = status.toLowerCase();
      }

      const total = await donationRequestsCollection.countDocuments(query);

      const requests = await donationRequestsCollection
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      res.send({
        requests,
        totalPages: Math.ceil(total / limit),
      });
    });

    // Search Donors
    app.get("/search-donors", async (req, res) => {
      const { bloodGroup, district, upazila } = req.query;

      const query = {
        role: "donor",
        status: "active",
      };

      if (bloodGroup) {
        query.bloodGroup = bloodGroup;
      }
      if (district) {
        query.district = district;
      }
      if (upazila) {
        query.upazila = upazila;
      }

      const result = await usersCollection.find(query).toArray();
      res.send(result);
    });

    // funding related apis
    app.post("/funding-checkout-session", verifyFBToken, async (req, res) => {
      const { amount, donorName } = req.body;

      const session = await stripe.checkout.sessions.create({
        line_items: [
          {
            price_data: {
              currency: "bdt",
              unit_amount: amount * 100,
              product_data: {
                name: `Blood Donation Fund by ${donorName}`,
              },
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        customer_email: req.decoded_email,

        metadata: {
          donorName,
          amount: amount.toString(),
        },

        success_url: `${process.env.SITE_DOMAIN}/dashboard/funding-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.SITE_DOMAIN}/dashboard/funding`,
      });

      res.send({ url: session.url });
    });

    // Funding Success
    app.patch("/funding-success", verifyFBToken, async (req, res) => {
      const sessionId = req.query.session_id;

      const session = await stripe.checkout.sessions.retrieve(sessionId);

      const transactionId = session.payment_intent;

      const alreadyExists = await fundingsCollection.findOne({ transactionId });

      if (alreadyExists) {
        return res.send({
          message: "already exists",
        });
      }

      if (session.payment_status === "paid") {
        const funding = {
          amount: session.amount_total / 100,
          donorName: session.metadata.donorName,
          donorEmail: session.customer_email,
          fundedAt: new Date(),
          transactionId,
        };

        const result = await fundingsCollection.insertOne(funding);

        return res.send({
          success: true,
          funding: result,
        });
      }
      res.send({ success: false });
    });

    // Get All Fundings
    app.get("/fundings", verifyFBToken, async (req, res) => {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 6;
      const skip = (page - 1) * limit;

      const total = await fundingsCollection.countDocuments();

      const funds = await fundingsCollection
        .find()
        .sort({ fundedAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      res.send({
        funds,
        totalPages: Math.ceil(total / limit),
      });
    });

    // Stats api
    app.get("/admin-stats", verifyFBToken, async (req, res) => {
      const pending = await donationRequestsCollection.countDocuments({
        requestStatus: "pending",
      });
      const inprogress = await donationRequestsCollection.countDocuments({
        requestStatus: "inprogress",
      });
      const done = await donationRequestsCollection.countDocuments({
        requestStatus: "done",
      });
      const canceled = await donationRequestsCollection.countDocuments({
        requestStatus: "canceled",
      });
      const totalDonors = await usersCollection.countDocuments({
        role: "donor",
      });

      const totalRequests = await donationRequestsCollection.countDocuments();

      const funds = await fundingsCollection.find().toArray();
      const totalFunding = funds.reduce((sum, fund) => sum + fund.amount, 0);

      res.send({
        totalDonors,
        totalRequests,
        totalFunding,
        statusStats: {
          pending,
          inprogress,
          done,
          canceled,
        },
      });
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
