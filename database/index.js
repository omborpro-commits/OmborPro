const { pool, query, publicQuery, withOrgContext, createOrgSchema, getGlobalUser, pingDb } = require('./ulanish');
const { uid, clean, dateUz, strField } = require('./yordamchi');
const initTables = require('./jadvallar');
const hodimlar = require('./hodimlar');
const jurnalMod = require('./jurnal');
const katalogMod = require('./katalog');
const firmalarMod = require('./firmalar');
const sozlamalarMod = require('./sozlamalar');
const omborMod = require('./ombor');
const transferReqMod = require('./transfer_req');
const hisobMod = require('./hisob');
const moliyaMod = require('./moliya');
const ishchiMod = require('./ishchi');
const telegramMod = require('./telegram-modul');
const ruxsatMod = require('./ruxsat');
const buyurtmaMod = require('./buyurtma');
const zakazlarMod = require('./zakazlar');
const sotuvMod = require('./sotuv');
const schotlarMod = require('./schotlar');
const zadanyaMod = require('./zadanya');
const firmaHisobMod = require('./firma_hisob');
const tolovMod = require('./tolov');

initTables().catch(e => {
  const log = require('../utils/logger')('database');
  log.error('initTables xatosi', { error: e.message, stack: e.stack });
});

module.exports = {
  pool, query, publicQuery, withOrgContext, createOrgSchema, getGlobalUser, pingDb,
  uid, clean, dateUz, strField,
  ...hodimlar,
  ...jurnalMod,
  ...katalogMod,
  ...firmalarMod,
  ...sozlamalarMod,
  ...omborMod,
  ...transferReqMod,
  ...hisobMod,
  ...moliyaMod,
  ...ishchiMod,
  ...telegramMod,
  ...ruxsatMod,
  ...buyurtmaMod,
  ...zakazlarMod,
  ...sotuvMod,
  ...schotlarMod,
  ...zadanyaMod,
  ...firmaHisobMod,
  ...tolovMod,
};
