const i18next = require('../utils/i18n');
const supported = ['uz', 'ru', 'en'];

module.exports = function langMiddleware(req, res, next) {
  const lang =
    req.query.lang ||
    req.headers['accept-language']?.split(',')[0]?.split('-')[0] ||
    req.user?.lang ||
    'uz';

  req.lang = supported.includes(lang) ? lang : 'uz';
  req.t = (key, opts) => i18next.t(key, { lng: req.lang, ...opts });
  next();
};
