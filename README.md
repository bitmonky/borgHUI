# borgHUI test Change here
### Borg Human Interface 
**A client conduit to the BorgIOS Network.

This will connect you to the existing BorgIOS network. You will need nodeJS nunning on your PC. There is no mobile app available. 

[![BorgSpace Video Thumbnail](https://img.youtube.com/vi/LM2EXU3aXd0/0.jpg)](https://youtu.be/LM2EXU3aXd0)


This node.js application runs on your machine allowing you to access BorgIOS using any standard web browser.

To use just run node borgHUIconduit.js  and then open your browser to http://localhost

### GJEX test balances

The GJEX trading screen currently uses a mock DOGE balance while the real DOGE
wallet integration is pending. The mock defaults to `1000.000000000` DOGE and
can be changed for a test run:

```
$env:BORGHUI_MOCK_DOGE_BALANCE = "2500"
node borgHUIconduit.js
```

On POSIX shells use `BORGHUI_MOCK_DOGE_BALANCE=2500 node borgHUIconduit.js`.

The base-asset balance (for the default `SHELLS / DOGE` pair this is SHELLS)
comes from the peerPays ledger. An existing btrader database must have
`BorgIOS/nodeJS/src/btraderMigration.sql` applied once so order owner ids can
hold BorgHUI's Base58 MUIDs.


Disclaimer: This project is experimental and under active development. BorgHUI Conduit may contain bugs, incomplete features, or breaking changes. It is not intended for production use, and no guarantees are made regarding reliability, data integrity, or security.

---
