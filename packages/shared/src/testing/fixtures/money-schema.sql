-- The tables the DTL/NSL Money Server creates at its first start, dumped from a local one
-- (mariadb-dump --no-data --compact). Dump them again after a Money Server upgrade.
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `balances` (
  `user` varchar(36) NOT NULL,
  `balance` int(10) NOT NULL,
  `status` tinyint(2) DEFAULT NULL,
  `type` tinyint(2) NOT NULL DEFAULT 0,
  PRIMARY KEY (`user`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci COMMENT='Rev.4';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `transactions` (
  `UUID` varchar(36) NOT NULL,
  `sender` varchar(36) NOT NULL,
  `receiver` varchar(36) NOT NULL,
  `amount` int(10) NOT NULL,
  `senderBalance` int(10) NOT NULL DEFAULT -1,
  `receiverBalance` int(10) NOT NULL DEFAULT -1,
  `objectUUID` varchar(36) DEFAULT NULL,
  `objectName` varchar(255) DEFAULT NULL,
  `regionHandle` varchar(36) NOT NULL,
  `regionUUID` varchar(36) NOT NULL,
  `type` int(10) NOT NULL,
  `time` int(11) NOT NULL,
  `secure` varchar(36) NOT NULL,
  `status` tinyint(1) NOT NULL,
  `commonName` varchar(128) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`UUID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci COMMENT='Rev.12';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `userinfo` (
  `user` varchar(36) NOT NULL,
  `simip` varchar(64) NOT NULL,
  `avatar` varchar(50) NOT NULL,
  `pass` varchar(36) NOT NULL DEFAULT '',
  `type` tinyint(2) NOT NULL DEFAULT 0,
  `class` tinyint(2) NOT NULL DEFAULT 0,
  `serverurl` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`user`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci COMMENT='Rev.3';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `totalsales` (
  `UUID` varchar(36) NOT NULL,
  `user` varchar(36) NOT NULL,
  `objectUUID` varchar(36) NOT NULL,
  `type` int(10) NOT NULL,
  `TotalCount` int(10) NOT NULL DEFAULT 0,
  `TotalAmount` int(10) NOT NULL DEFAULT 0,
  `time` int(11) NOT NULL,
  PRIMARY KEY (`UUID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3 COLLATE=utf8mb3_general_ci COMMENT='Rev.3';
/*!40101 SET character_set_client = @saved_cs_client */;
