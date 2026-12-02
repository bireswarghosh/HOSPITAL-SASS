# Database table usage report

Generated: 2026-11-10T15:06:32.502Z

- Tables scanned: **403**
- Exact zero-row tables: **116**
- Completely unused candidates (0 rows + no source/script reference): **11**
- Empty but wired (0 rows + referenced somewhere): **105**
- Nonzero rows but no `src/` reference: **78**

## Completely unused candidates

These are the safest candidates to remove: **0 rows**, no table/model reference in `src/` and no reference in `scripts/`.

| Table | Rows | Size | Modeled in schema | Referenced in src | Referenced in scripts |
|---|---:|---:|---|---|---|
| `ai_calling_recharges` | 0 | 16 KB | yes | no | no |
| `appointment_booking_app_doctor` | 0 | 24 KB | yes | no | no |
| `appointment_booking_app_pickup` | 0 | 24 KB | yes | no | no |
| `atcbdt03` | 0 | 8.0 KB | yes | no | no |
| `atcbdt05` | 0 | 8.0 KB | yes | no | no |
| `atcbhd03` | 0 | 16 KB | yes | no | no |
| `atcbhd05` | 0 | 16 KB | yes | no | no |
| `billreffr01` | 0 | 16 KB | yes | no | no |
| `caseservicedtl` | 0 | 0 B | yes | no | no |
| `finalbilldisc` | 0 | 0 B | yes | no | no |
| `mrd_legacy_export` | 0 | 24 KB | yes | no | no |

## Empty but wired

These tables have **0 rows** but are referenced by source code or scripts. Do not remove without confirming the feature is retired.

| Table | Rows | Size | In src | In scripts |
|---|---:|---:|---|---|
| `agentbusn` | 0 | 8.0 KB | yes | yes |
| `agentcommissiomdtl` | 0 | 8.0 KB | yes | yes |
| `atcbdt01` | 0 | 8.0 KB | no | yes |
| `atcbhd01` | 0 | 16 KB | no | yes |
| `autodiscount` | 0 | 8.0 KB | no | yes |
| `barcodeseq` | 0 | 0 B | yes | yes |
| `biochemistry` | 0 | 24 KB | yes | yes |
| `birthcer` | 0 | 8.0 KB | no | yes |
| `bloodformatlisvalue` | 0 | 0 B | no | yes |
| `bodyfluid01` | 0 | 24 KB | no | yes |
| `bom` | 0 | 16 KB | yes | yes |
| `bomdtl` | 0 | 8.0 KB | no | yes |
| `casewiseagent` | 0 | 8.0 KB | yes | yes |
| `companymst` | 0 | 16 KB | yes | yes |
| `companytestrate` | 0 | 32 KB | yes | yes |
| `companywisebedrate` | 0 | 32 KB | yes | yes |
| `companywiseothercharges` | 0 | 32 KB | yes | yes |
| `companywiseotitemrate` | 0 | 32 KB | yes | yes |
| `consententry` | 0 | 16 KB | no | yes |
| `copaymentmst` | 0 | 8.0 KB | no | yes |
| `cropdisc` | 0 | 8.0 KB | no | yes |
| `culmedhd` | 0 | 8.0 KB | yes | yes |
| `culturedtl` | 0 | 8.0 KB | no | yes |
| `culturemed` | 0 | 8.0 KB | yes | yes |
| `culturemst` | 0 | 24 KB | no | yes |
| `deathcer` | 0 | 8.0 KB | no | yes |
| `dietentry` | 0 | 16 KB | no | yes |
| `discavd` | 0 | 24 KB | no | yes |
| `discertdet` | 0 | 16 KB | no | yes |
| `dischargetemplatedet` | 0 | 16 KB | no | yes |
| `doctorcashpayment` | 0 | 16 KB | no | yes |
| `doctorcommissiondtl` | 0 | 8.0 KB | no | yes |
| `docvtime` | 0 | 8.0 KB | no | yes |
| `dpackageprofiletest` | 0 | 8.0 KB | yes | no |
| `dripcategory` | 0 | 8.0 KB | yes | yes |
| `dripcategorymaster` | 0 | 16 KB | no | yes |
| `dtproperties` | 0 | 16 KB | no | yes |
| `duebillmst` | 0 | 8.0 KB | yes | yes |
| `duereceipt` | 0 | 16 KB | no | yes |
| `eyesaledtl` | 0 | 8.0 KB | no | yes |
| `eyesalemst` | 0 | 24 KB | yes | yes |
| `fixedformateprint` | 0 | 8.0 KB | no | yes |
| `goodsreplacednote` | 0 | 16 KB | no | yes |
| `gstmst` | 0 | 8.0 KB | no | yes |
| `healthdtl` | 0 | 8.0 KB | no | yes |
| `healthmst` | 0 | 8.0 KB | yes | yes |
| `hospital_task` | 0 | 40 KB | yes | no |
| `impl_i_table` | 0 | 8.0 KB | no | yes |
| `impl_sampledata` | 0 | 8.0 KB | no | yes |
| `indoorcompanybedch` | 0 | 8.0 KB | no | yes |
| `indoorcompanyotch` | 0 | 8.0 KB | no | yes |
| `indoorcompanyothch` | 0 | 8.0 KB | no | yes |
| `issuedtl01` | 0 | 8.0 KB | no | yes |
| `issuemeddtlc` | 0 | 8.0 KB | no | yes |
| `issuemedmasterc` | 0 | 16 KB | no | yes |
| `issuemst01` | 0 | 16 KB | no | yes |
| `itemdtl` | 0 | 8.0 KB | no | yes |
| `itemopbal` | 0 | 8.0 KB | no | yes |
| `ivfbloodtestdtl` | 0 | 16 KB | yes | yes |
| `ivfbloodtesthdr` | 0 | 16 KB | yes | yes |
| `marketing` | 0 | 8.0 KB | yes | yes |
| `marketingex` | 0 | 8.0 KB | yes | yes |
| `moneyreceipt` | 0 | 0 B | yes | no |
| `monitoring_incident` | 0 | 120 KB | yes | yes |
| `monitoring_query_observation` | 0 | 32 KB | yes | yes |
| `mrd_alert` | 0 | 64 KB | yes | no |
| `mrd_approval` | 0 | 64 KB | yes | no |
| `mrd_approval_step` | 0 | 48 KB | yes | no |
| `mrd_document_comment` | 0 | 48 KB | yes | no |
| `mrd_document_request` | 0 | 64 KB | yes | no |
| `mrd_document_share` | 0 | 56 KB | yes | no |
| `mrd_document_tag` | 0 | 40 KB | yes | no |
| `mrd_folder_member` | 0 | 16 KB | yes | no |
| `mrd_portal_session` | 0 | 72 KB | yes | no |
| `mrd_reminder` | 0 | 48 KB | yes | no |
| `mrd_request_upload` | 0 | 48 KB | yes | no |
| `mrd_retention_policy` | 0 | 40 KB | yes | no |
| `mrd_share_link` | 0 | 56 KB | yes | no |
| `mrd_share_link_access` | 0 | 48 KB | yes | no |
| `mrd_signing_request` | 0 | 64 KB | yes | no |
| `mrd_signing_signer` | 0 | 48 KB | yes | no |
| `mrd_subcategory` | 0 | 24 KB | yes | no |
| `opdmed` | 0 | 8.0 KB | yes | yes |
| `opdmoneyreceipt` | 0 | 0 B | yes | no |
| `pack` | 0 | 16 KB | yes | yes |
| `passwordresettoken` | 0 | 80 KB | yes | yes |
| `reportapproval` | 0 | 16 KB | no | yes |
| `requimeddetail` | 0 | 8.0 KB | no | yes |
| `requimedmaster` | 0 | 8.0 KB | no | yes |
| `roomno` | 0 | 16 KB | no | yes |
| `rptaprvlcaseno` | 0 | 8.0 KB | no | yes |
| `sampletype` | 0 | 32 KB | yes | yes |
| `sampletype_template` | 0 | 16 KB | yes | yes |
| `serviceotherch` | 0 | 8.0 KB | yes | yes |
| `subscription_payment` | 0 | 32 KB | yes | no |
| `support_ticket` | 0 | 56 KB | yes | no |
| `support_ticket_message` | 0 | 48 KB | yes | no |
| `testgroupdtl` | 0 | 0 B | yes | yes |
| `testgroupdtl_template` | 0 | 24 KB | yes | yes |
| `testproprepoval` | 0 | 8.0 KB | no | yes |
| `tpaapproval` | 0 | 8.0 KB | no | yes |
| `unadjvou` | 0 | 8.0 KB | no | yes |
| `visitour` | 0 | 16 KB | yes | yes |
| `whatsapp_calendar_events` | 0 | 16 KB | no | yes |
| `whatsapp_contacts` | 0 | 32 KB | yes | yes |

## Nonzero rows but no src reference

Likely legacy/orphan data for this Next.js app. They may still be used by the old legacy backend, so review before deleting.

| Table | Rows | Size | In src | In scripts |
|---|---:|---:|---|---|
| `issuemeddtl` | 2,32,631 | 112 MB | no | yes |
| `billdtl01` | 1,42,898 | 92 MB | no | no |
| `usertrial` | 9,64,807 | 81 MB | no | yes |
| `billmaster01` | 44,111 | 39 MB | no | no |
| `extimate` | 92,845 | 23 MB | no | yes |
| `issuemedmaster` | 25,642 | 15 MB | no | yes |
| `atcbdt11` | 25,793 | 9.7 MB | no | no |
| `atcbdt12` | 24,182 | 9.1 MB | no | no |
| `atcbdt10` | 18,488 | 7.0 MB | no | no |
| `medeadvancereceipt` | 14,340 | 6.6 MB | no | yes |
| `returnmeddtl` | 14,964 | 6.2 MB | no | yes |
| `atcbhd11` | 11,829 | 5.4 MB | no | no |
| `atcbhd12` | 11,488 | 5.2 MB | no | no |
| `atcbdt09` | 13,202 | 5.0 MB | no | no |
| `atcbhd10` | 9,873 | 4.5 MB | no | no |
| `atcbhd09` | 9,073 | 4.2 MB | no | no |
| `stockadjdtl` | 10,136 | 2.6 MB | no | yes |
| `medeindoorbill` | 3,483 | 2.1 MB | no | yes |
| `atcbdt08` | 4,243 | 1.6 MB | no | no |
| `returnmedmaster` | 2,928 | 1.6 MB | no | yes |
| `atcbhd08` | 2,206 | 1.1 MB | no | no |
| `ctest01` | 1,973 | 864 KB | no | yes |
| `dueparty` | 825 | 232 KB | no | yes |
| `itemsubgroup` | 637 | 224 KB | no | yes |
| `stocktrnsdtl` | 462 | 176 KB | no | yes |
| `duepartydtl` | 481 | 160 KB | no | yes |
| `itemgroup` | 203 | 96 KB | no | yes |
| `stocktrns` | 98 | 96 KB | no | yes |
| `doctorvisitrate` | 297 | 88 KB | no | no |
| `atcbhd07` | 39 | 80 KB | no | no |
| `health_card_usage_logs` | 1 | 80 KB | no | yes |
| `nurse_notes` | 2 | 80 KB | no | yes |
| `atcbdt07` | 39 | 72 KB | no | no |
| `atcbhd06` | 28 | 72 KB | no | no |
| `bedoccustatus` | 277 | 72 KB | no | no |
| `challandtl` | 59 | 64 KB | no | yes |
| `doctorvisitsetup` | 101 | 64 KB | no | yes |
| `atcbdt06` | 28 | 56 KB | no | no |
| `dietchart` | 2 | 48 KB | no | yes |
| `acgroup` | 9 | 40 KB | no | yes |
| `acsubgrp` | 4 | 40 KB | no | yes |
| `atcbhd02` | 5 | 40 KB | no | no |
| `atcbhd04` | 8 | 40 KB | no | no |
| `atcbhd13` | 2 | 40 KB | no | no |
| `atcbhd14` | 7 | 40 KB | no | no |
| `atcbhd15` | 6 | 40 KB | no | no |
| `atcbhd17` | 9 | 40 KB | no | no |
| `challan` | 14 | 40 KB | no | yes |
| `creditcareofmst` | 1 | 40 KB | no | yes |
| `indoorcompany` | 1 | 40 KB | no | yes |
| `issuedepmaster` | 1 | 40 KB | no | yes |
| `retest` | 4 | 40 KB | no | yes |
| `diagnostic_settings` | 1 | 32 KB | no | yes |
| `encript` | 1 | 32 KB | no | yes |
| `patienthistort` | 2 | 32 KB | no | yes |
| `whatsapp_global_banner` | 2 | 32 KB | no | yes |
| `whatsapp_media_gallery` | 13 | 32 KB | no | yes |
| `ai_calling_balance` | 1 | 24 KB | no | no |
| `atcbdt02` | 6 | 24 KB | no | no |
| `atcbdt04` | 8 | 24 KB | no | no |
| `atcbdt13` | 2 | 24 KB | no | no |
| `atcbdt14` | 7 | 24 KB | no | no |
| `atcbdt15` | 6 | 24 KB | no | no |
| `atcbdt17` | 9 | 24 KB | no | no |
| `billformatmaster` | 8 | 24 KB | no | yes |
| `buisiness2` | 2 | 24 KB | no | yes |
| `creditrec` | 2 | 24 KB | no | yes |
| `discothermaster` | 9 | 24 KB | no | yes |
| `discounttype` | 3 | 24 KB | no | yes |
| `indendtl` | 1 | 24 KB | no | yes |
| `issuedepdtl` | 1 | 24 KB | no | yes |
| `medicineparamiter` | 1 | 24 KB | no | yes |
| `packageotherch` | 6 | 24 KB | no | yes |
| `packexclude` | 1 | 24 KB | no | yes |
| `requidigodetail` | 8 | 24 KB | no | yes |
| `requidigomaster` | 3 | 24 KB | no | yes |
| `retestdtl` | 8 | 24 KB | no | yes |
| `refedit` | 1 | 8.0 KB | no | yes |
