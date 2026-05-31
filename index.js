const express = require('express');
const cors = require('cors');
const app = express();

require('dotenv').config()

const port = process.env.PORT || 3000;

// middleware
app.use(express.json());
app.use(cors());

// const serviceAccount = require("./firebase-admin-key.json");


// const fs = require('fs');
// const key = fs.readFileSync('./firebase-admin-service-key.json', 'utf8')
// const base64 = Buffer.from(key).toString('base64')
// console.log(base64)

// const decoded = Buffer.from(process.env.JWT_SECRET, 'base64').toString('utf8')
// const serviceAccount = JSON.parse(decoded);


const { MongoClient, ServerApiVersion } = require('mongodb');
const uri = `mongodb://${process.env.DB_USER}:${process.env.DB_PASS}@ac-h9xr8sg-shard-00-00.wsasknz.mongodb.net:27017,ac-h9xr8sg-shard-00-01.wsasknz.mongodb.net:27017,ac-h9xr8sg-shard-00-02.wsasknz.mongodb.net:27017/?ssl=true&replicaSet=atlas-jjlin3-shard-0&authSource=admin&appName=Cluster0`;
// const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.wsasknz.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();




    // Send a ping to confirm a successful connection
//     await client.db("admin").command({ ping: 1 });
//     console.log("Pinged your deployment. You successfully connected to MongoDB!");
//   }
   finally {
    // Ensures that the client will close when you finish/error
    await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Blood Donation Server Running');
});

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});