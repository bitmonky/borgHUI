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

### BTrader escrow passphrase

Each BTrader cell keeps its custody passphrase in a node-local
`keys/btraderEscrow.key` file (mode `0600`). The file is generated
automatically the first time that node handles an escrow custodian offer, so
no PM2 environment variable is needed. If an older node still has
`BTRADER_ESCROW_PASSPHRASE` set, it is copied into the key file on first use
and can then be removed from the process environment.

Back up this file as part of the node's secrets; deleting or replacing it
makes that node's encrypted custody copy unreadable. The first authenticated
`btraderEscrowInfo` call or sell attempt creates the escrow wallet once three
custodians have successfully stored its key.


Disclaimer: This project is experimental and under active development. BorgHUI Conduit may contain bugs, incomplete features, or breaking changes. It is not intended for production use, and no guarantees are made regarding reliability, data integrity, or security.

---
