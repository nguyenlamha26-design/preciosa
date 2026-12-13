// Mã quốc gia ISO 3166-1 theo châu lục. Tên lấy từ Intl.DisplayNames theo ngôn ngữ đang chọn.
const CHAU_LUC = {
  'chau-a': 'AF AM AZ BH BD BT BN KH CN CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE HK MO',
  'chau-au': 'AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA',
  'chau-phi': 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  'bac-my': 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US PR',
  'nam-my': 'AR BO BR CL CO EC GY PY PE SR UY VE',
  'dai-duong': 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU'
};

const QuocGia = (() => {
  const bo = {};
  const co = (ma) => String.fromCodePoint(...[...ma].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
  function danhSach(langue) {
    if (bo[langue]) return bo[langue];
    let ten = null;
    try { ten = new Intl.DisplayNames([langue], { type: 'region' }); } catch (e) { /* trình duyệt cũ */ }
    const ds = [];
    for (const [chau, chuoi] of Object.entries(CHAU_LUC)) {
      for (const ma of chuoi.split(' ')) {
        let t = null;
        if (ten) { try { t = ten.of(ma); } catch (e) { /* bỏ qua */ } }
        ds.push({ ma, ten: t && t !== ma ? t : (ma === 'XK' ? 'Kosovo' : ma), chau, co: co(ma) });
      }
    }
    ds.sort((a, b) => a.ten.localeCompare(b.ten, langue));
    return (bo[langue] = ds);
  }
  return {
    danhSach,
    tim: (ma, langue) => danhSach(langue).find((q) => q.ma === ma),
    chau: Object.keys(CHAU_LUC),
    soTheoChau: (chau) => CHAU_LUC[chau].split(' ').length,
  };
})();
