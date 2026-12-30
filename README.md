# borgHUI test Change here
### Borg Human Interface 
**A client conduit to the BorgIOS Network.

This will connect you to the existing BorgIOS network. You will need nodeJS nunning on your PC. There is no mobile app available. 

[![BorgSpace Video Thumbnail](https://img.youtube.com/vi/LM2EXU3aXd0/0.jpg)](https://youtu.be/LM2EXU3aXd0)


This node.js application runs on your machine allowing you to access BorgIOS using any standard web browser.

To use just run node borgHUIconduit.js  and then open your browser to http://localhost

### GJEX balances

The GJEX trading screen uses the user's real DOGE ledger account balance from
the borgDogeNodeCell network. For the default `SHELLS / DOGE` pair, DOGE is the
quote asset and SHELLS is the base asset. The SHELLS balance comes from the
peerPays ledger.

At startup BorgHUI asks a DOGE node to find the account for the local Borg MUID,
or create a new deposit address with an opening balance of zero DOGE. An
existing btrader database must have `BorgIOS/nodeJS/src/btraderMigration.sql`
applied once so order owner ids can hold BorgHUI's Base58 MUIDs.


Disclaimer: This project is experimental and under active development. BorgHUI Conduit may contain bugs, incomplete features, or breaking changes. It is not intended for production use, and no guarantees are made regarding reliability, data integrity, or security.

---
