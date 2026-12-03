// Plain-language observations built from the record book. Each finding needs real
// evidence from at least two days; with too little data nothing is said.
(() => {
  const goodStates = ["light", "spirit"];
  const lowStates = ["sleepy", "puffy"];
  const stateLabel = (id) => Journal.states.find((item) => item.id === id)?.label ?? "";
  const dayLabel = (date) => Journal.dayName(date);

  function refinedLunch(date) {
    return Journal.readMeals(date).some((meal) => Journal.kindKeyOf(meal) === "lunch" &&
      (Array.isArray(meal.foods) && meal.foods.length
        ? meal.foods.some((food) => NutritionVisual.isRefinedCarb(food))
        : NutritionVisual.isRefinedCarb({ name: meal.name })));
  }
  const sleepyAfternoon = (date) => {
    const afternoon = Journal.afternoonOn(date);
    return afternoon ? afternoon !== "clear" : Journal.stateOn(date) === "sleepy";
  };
  const clearAfternoon = (date) => Journal.afternoonOn(date) === "clear";
  const walkedAfterLunch = (date) => Journal.exercisesOn(date).some((item) => item.afterMeal && item.at >= 690 && item.at <= 900);
  const daySugar = (date) => Journal.dayFocusNutrients(Journal.readMeals(date)).find((item) => item.key === "addedSugar")?.value ?? null;
  const dayRefined = (date) => Journal.readMeals(date).reduce((sum, meal) =>
    sum + (Array.isArray(meal.foods) && meal.foods.length
      ? meal.foods.filter((food) => NutritionVisual.isRefinedCarb(food)).length
      : NutritionVisual.isRefinedCarb({ name: meal.name }) ? 1 : 0), 0);

  // The sticker of a real dish on those days, so a finding shows what was actually eaten.
  function dishOn(dates, predicate) {
    for (const date of dates) {
      for (const meal of Journal.readMeals(date)) {
        if (!predicate(meal)) continue;
        const group = FoodStickers.groups([meal], date)[0];
        const food = group.foods.find((item) => item.hasSticker && (predicate.food ? predicate.food(item) : true));
        if (food) return { kind: "sticker", photo: food.photo, cutout: food.cutout, name: food.name };
      }
    }
    return null;
  }
  const lunchMeal = (meal) => Journal.kindKeyOf(meal) === "lunch";
  const refinedLunchMeal = Object.assign((meal) => lunchMeal(meal), { food: (food) => food.refinedCarb });
  const snackMeal = (meal) => Journal.kindKeyOf(meal) === "snack";

  function week(weekStart) {
    const dates = Array.from({ length: 7 }, (_, i) => Journal.addDays(weekStart, i)).filter((date) => date <= Journal.today);
    const findings = [];

    // Refined-carb lunch and a sleepy afternoon.
    const refinedSleepy = dates.filter((date) => refinedLunch(date) && sleepyAfternoon(date) && !walkedAfterLunch(date));
    if (refinedSleepy.length >= 2) {
      findings.push({ id: "refinedSleepy", tone: "low", icons: [dishOn(refinedSleepy, refinedLunchMeal) ?? "grain", "plus", "sleepy"],
        text: "午饭以面或米饭为主的 " + refinedSleepy.length + " 天，下午都说有点困。", dates: refinedSleepy });
    }
    // The same kind of lunch with an after-meal walk.
    const walked = dates.filter((date) => refinedLunch(date) && walkedAfterLunch(date) && clearAfternoon(date));
    if (walked.length >= 1 && refinedSleepy.length >= 1) {
      findings.push({ id: "walkHelps", tone: "good", icons: [dishOn(walked, refinedLunchMeal) ?? "grain", "plus", "walk", "light"],
        text: "同样吃面或米饭，饭后走了一走的那" + (walked.length > 1 ? " " + walked.length + " 天" : "天") + "，下午没犯困。", dates: walked });
    }
    // Good days: what they share.
    const good = dates.filter((date) => goodStates.includes(Journal.stateOn(date)));
    if (good.length >= 2) {
      const moved = good.filter((date) => Journal.movementSummary(date).total > 0);
      const lightLunch = good.filter((date) => !refinedLunch(date) && Journal.readMeals(date).some((meal) => Journal.kindKeyOf(meal) === "lunch"));
      const parts = [];
      if (lightLunch.length === good.length) parts.push("午饭都吃得清淡");
      if (moved.length === good.length) parts.push("也都动了动");
      if (parts.length) {
        findings.push({ id: "goodDays", tone: "good", icons: [dishOn(good, lunchMeal) ?? "lunch", "plus", ...(moved.length === good.length ? ["walk"] : []), Journal.stateOn(good[0]) === "spirit" ? "spirit" : "light"],
          text: "你觉得轻盈或精神的 " + good.length + " 天，" + parts.join("，") + "。", dates: good });
      }
    }
    // A low day with lots of sugar.
    const low = dates.filter((date) => lowStates.includes(Journal.stateOn(date)));
    const sugars = dates.map(daySugar).filter((value) => value !== null);
    if (low.length && sugars.length >= 3) {
      const max = Math.max(...sugars);
      const peak = low.find((date) => daySugar(date) === max && max > 0);
      if (peak) findings.push({ id: "sugarLow", tone: "low", icons: ["sugar", "plus", Journal.stateOn(peak)],
        text: dayLabel(peak) + "添加糖是这周最多的一天，那天你觉得" + stateLabel(Journal.stateOn(peak)) + "。", dates: [peak] });
    }
    // Goal-aligned findings: low-sugar days & good state.
    const focusId = Journal.readDietFocus().id;
    if (focusId === "sugar") {
      const lowSugarGood = dates.filter((date) => {
        const s = daySugar(date);
        return s !== null && s <= 25 && goodStates.includes(Journal.stateOn(date));
      });
      if (lowSugarGood.length >= 2) {
        findings.push({ id: "sugarGoodDays", tone: "good", icons: ["sugar", "plus", "light"],
          text: "添加糖 ≤ 25g 的日子里，有 " + lowSugarGood.length + " 天你都觉得轻盈或有精神。", dates: lowSugarGood });
      }
    }
    if (focusId === "antiInflammatory") {
      const fiberGood = dates.filter((date) => {
        const f = Journal.dayFocusNutrients(Journal.readMeals(date)).find((item) => item.key === "fiber")?.value ?? null;
        return f !== null && f >= 18 && goodStates.includes(Journal.stateOn(date));
      });
      if (fiberGood.length >= 2) {
        findings.push({ id: "fiberGoodDays", tone: "good", icons: ["fiber", "plus", "light"],
          text: "膳食纤维够足的 " + fiberGood.length + " 天里，你都觉得轻盈不浮肿。", dates: fiberGood });
      }
    }
    // Period and extra snacks.
    const periodDays = dates.filter((date) => Journal.periodEnabled() && Journal.periodOn(date));
    if (periodDays.length >= 2) {
      const snacks = (list) => list.reduce((sum, date) => sum + Journal.readMeals(date).filter((meal) => Journal.kindKeyOf(meal) === "snack").length, 0) / Math.max(1, list.length);
      const others = dates.filter((date) => !periodDays.includes(date) && Journal.readMeals(date).length);
      const more = snacks(periodDays) - (others.length ? snacks(others) : 0);
      if (more >= 0.5) {
        findings.push({ id: "periodSnacks", tone: "period", icons: ["period", "right", dishOn(periodDays, snackMeal) ?? "snack"],
          text: "经期这 " + periodDays.length + " 天，你每天多吃了一次加餐。这是身体在要能量，不用怪自己。", dates: periodDays });
      }
    }
    // A period finding leads, as in the design.
    findings.sort((a, b) => (b.id === "periodSnacks") - (a.id === "periodSnacks"));
    return findings;
  }

  function movement(weekStart) {
    const dates = Array.from({ length: 7 }, (_, i) => Journal.addDays(weekStart, i));
    const days = dates.map((date) => Journal.movementSummary(date));
    return {
      aerobic: days.reduce((sum, day) => sum + day.aerobic + day.legacy, 0),
      strength: days.reduce((sum, day) => sum + day.strengthCount, 0),
      walks: days.map((day) => day.walks > 0),
      bars: days.map((day) => day.aerobic + day.legacy),
      any: days.some((day) => day.total > 0)
    };
  }

  function sugarWeek(weekStart) {
    const dates = Array.from({ length: 7 }, (_, i) => Journal.addDays(weekStart, i));
    const previous = Array.from({ length: 7 }, (_, i) => Journal.addDays(weekStart, i - 7));
    const avg = (list) => {
      const values = list.map(daySugar).filter((value) => value !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const refined = dates.map(dayRefined);
    const refinedBefore = previous.map(dayRefined).reduce((a, b) => a + b, 0);
    return {
      sugarDays: dates.map((date) => (daySugar(date) ?? 0) >= 10),
      sugarAvg: avg(dates), sugarAvgBefore: avg(previous),
      refinedDays: refined.map((count) => count > 0),
      refinedTotal: refined.reduce((a, b) => a + b, 0), refinedBefore
    };
  }

  // ---- Period review ----
  function review(period) {
    const before = Array.from({ length: 28 }, (_, i) => Journal.addDays(period.start, -28 + i)).filter((date) => date <= Journal.today);
    const days = period.days.map((date, index) => ({
      date, index: index + 1, record: Journal.periodOn(date), state: Journal.stateOn(date),
      meals: Journal.readMeals(date)
    }));
    const has = (id) => days.filter((day) => day.record?.feelings.includes(id) || (id === "sleepy" && day.state === "sleepy"));
    const items = [];
    const sleepyDays = has("sleepy");
    const firstTwo = sleepyDays.length >= 2 && sleepyDays[0].index === 1 && sleepyDays[1].index === 2;
    if (sleepyDays.length) {
      const late = before.slice(-14).filter((date) => Journal.readMeals(date).some((meal) => Journal.mealMinutes(meal) >= 22 * 60 + 30));
      items.push({ id: "sleepy", icon: "sleepy", title: firstTwo ? "头两天特别困" : sleepyDays.length >= 2 ? "有几天特别困" : "有一天特别困", badge: sleepyDays.length + " 天",
        text: late.length >= 3 ? "前两周有 " + late.length + " 个晚上很晚还在吃东西，睡得晚了些。" : "经期很困时，可以回头看看前几周睡得够不够。",
        dates: late.slice(0, 2).map(Journal.shortDate).concat(late.length > 2 ? ["还有 " + (late.length - 2) + " 天"] : []) });
    }
    const backDays = has("backache");
    if (backDays.length) {
      const strength = before.reduce((sum, date) => sum + Journal.movementSummary(date).strengthCount, 0);
      const sessions = before.reduce((sum, date) => sum + Journal.movementSummary(date).sessions.length, 0);
      const prevRun = Journal.periods().filter((run) => run.ended && run.start < period.start).at(-1);
      const backPrev = prevRun ? prevRun.days.filter((date) => Journal.periodOn(date)?.feelings.includes("backache")).length : null;
      items.push({ id: "backache", icon: "back", title: "腰酸",
        badge: backPrev === null ? backDays.length + " 天" : backDays.length < backPrev ? "比上次轻" : backDays.length > backPrev ? "比上次多" : "和上次一样", good: backPrev !== null && backDays.length < backPrev,
        text: strength ? "这个月你运动了 " + sessions + " 次，其中 " + strength + " 次是力量。练腰背会让经期的腰酸轻一些。"
          : "久坐会让经期腰酸更明显。平时练练腰背，下次会轻一些。" });
    }
    const crave = has("craveSweet").concat(has("veryHungry")).filter((day, i, list) => list.indexOf(day) === i);
    if (crave.length) {
      const snacks = days.flatMap((day) => day.meals.filter((meal) => Journal.kindKeyOf(meal) === "snack"));
      items.push({ id: "crave", icon: "heart", title: "想吃甜的", badge: crave.length + " 天",
        text: snacks.length ? "这几天加了 " + snacks.length + " 次餐，一份就满足了。想吃就吃，这很正常。" : "想吃就吃一点，换成温和的选择会舒服很多。",
        snacks: snacks.slice(0, 3) });
    }
    if (has("cramps").length) {
      items.push({ id: "cramps", icon: "period", title: "肚子疼", badge: has("cramps").length + " 天",
        text: "痛经不用硬扛，按医生建议可以早点吃止痛药。" });
    }
    const previous = Journal.periods().filter((run) => run.ended && run.start < period.start).at(-1) ?? null;
    const count = (run, predicate) => run ? run.days.filter(predicate).length : null;
    const snacksIn = (run) => run ? run.days.reduce((sum, date) => sum + Journal.readMeals(date).filter((meal) => Journal.kindKeyOf(meal) === "snack").length, 0) : null;
    const sleepyIn = (run) => count(run, (date) => Journal.periodOn(date)?.feelings.includes("sleepy") || Journal.stateOn(date) === "sleepy");
    const sugarIn = (run) => {
      if (!run) return null;
      const values = run.days.map((date) => Journal.dayFocusNutrients(Journal.readMeals(date)).find((item) => item.key === "addedSugar")?.value ?? null).filter((value) => value !== null);
      return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
    };
    const sugarNow = sugarIn(period), sugarBefore = sugarIn(previous);
    const compare = previous ? [
      { label: "犯困", before: sleepyIn(previous), now: sleepyIn(period), unit: "天" },
      { label: "加餐", before: snacksIn(previous), now: snacksIn(period), unit: "次" },
      sugarNow !== null && sugarBefore !== null
        ? { label: "添加糖", before: sugarBefore, now: sugarNow, unit: "g/天", percent: true }
        : { label: "天数", before: previous.length, now: period.length, unit: "天" }
    ] : [];
    const backBefore = previous ? count(previous, (date) => Journal.periodOn(date)?.feelings.includes("backache")) : null;
    const better = [];
    if (previous && backDays.length < backBefore) better.push("腰酸少了");
    if (previous && sleepyIn(period) < sleepyIn(previous)) better.push("也没那么困");
    else if (previous && sleepyIn(period) === 0 && sleepyIn(previous) === 0) better.push("精神也不错");
    const easier = previous && sleepyIn(period) <= sleepyIn(previous) && backDays.length <= count(previous, (date) => Journal.periodOn(date)?.feelings.includes("backache"));
    const headline = previous ? (easier ? "这次比上次轻松一些" : "这次辛苦了一些") : "这是记下的第一次经期";
    const sub = items.length ? "身体在这几天提醒你的事，都整理在下面了" : "这几天的记录都在下面，记得越多，下次能看出的越多";
    return { days, items, compare, previous, headline, headline2: better.join("，"), sub };
  }

  // ---- Album: every dish ever recorded, grouped by name, with how people felt after it ----
  const feelingTone = (id) => Journal.mealFeelings.find((item) => item.id === id)?.tone;
  const plainName = (name) => String(name).replace(/(?:[（(]?(?:\d+(?:\.\d+)?|[一二两三四五六七八九十]+)\s*(?:克|碗|个|只|盒|份|杯|盘|瓶|片|块|颗|根)[）)]?)$/u, "")
    .replace(/^[一二两三四五六七八九十]+(?:碗|个|只|盒|份|杯|盘|瓶|片|块|颗|根)/u, "").trim() || String(name);
  const plantWords = /青椒|彩椒|卷心菜|白菜|番茄|西红柿|黄瓜|胡萝卜|西兰花|生菜|菠菜|芹菜|茄子|苹果|香蕉|橙子|猕猴桃|橘子|莓|水果|沙拉|蔬菜|菌|菇|豆角|秋葵/u;

  function foods(fromDate = "0000-01-01", toDate = Journal.today) {
    const groups = new Map();
    // Walk back from today; the journal keeps meals in this browser, so a year is plenty.
    const dates = [];
    const start = fromDate === "0000-01-01" ? Journal.addDays(toDate, -400) : fromDate;
    for (let date = start; date <= toDate; date = Journal.addDays(date, 1)) if (Journal.readMeals(date).length) dates.push(date);
    for (const date of dates) {
      const afternoon = Journal.afternoonOn(date);
      const state = Journal.stateOn(date);
      for (const meal of Journal.readMeals(date)) {
        const group = FoodStickers.groups([meal], date)[0];
        const items = group.foods.length ? group.foods : [{ name: meal.name, energy: Number.isFinite(meal.kcal) ? meal.kcal : null, nutrients: {}, hasSticker: false, photo: Journal.photoFor(meal) }];
        const feelings = Journal.feelingsFor(meal.id);
        const kind = Journal.kindKeyOf(meal);
        const walked = Journal.exercisesOn(date).some((e) => e.afterMeal && e.at >= Journal.mealMinutes(meal) && e.at <= Journal.mealMinutes(meal) + 150);
        for (const item of items) {
          const name = plainName(item.name);
          const entry = groups.get(name) ?? { name, times: [], refined: false, plant: plantWords.test(name) };
          entry.times.push({ date, kind, meal, food: item, feelings, afternoon: kind === "lunch" ? afternoon : null, state, walked,
            period: Journal.periodEnabled() && !!Journal.periodOn(date) });
          if (NutritionVisual.isRefinedCarb(item)) entry.refined = true;
          if (item.hasSticker) entry.sticker = item;
          groups.set(name, entry);
        }
      }
    }
    return [...groups.values()].map((entry) => {
      const count = entry.times.length;
      const tally = new Map();
      for (const time of entry.times) for (const id of time.feelings) tally.set(id, (tally.get(id) ?? 0) + 1);
      const sleepy = entry.times.filter((t) => t.afternoon && t.afternoon !== "clear").length;
      if (sleepy) tally.set("afternoonSleepy", sleepy);
      const good = entry.times.filter((t) => t.feelings.some((id) => feelingTone(id) === "good")).length;
      const low = entry.times.filter((t) => t.feelings.some((id) => feelingTone(id) === "warn") || (t.afternoon && t.afternoon !== "clear")).length;
      const kinds = new Map();
      for (const t of entry.times) if (t.kind) kinds.set(t.kind, (kinds.get(t.kind) ?? 0) + 1);
      const usualKind = [...kinds.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      const energies = entry.times.map((t) => t.food.energy).filter((v) => NutritionVisual.known(v));
      const avg = (key) => {
        const values = entry.times.map((t) => t.food.nutrients?.[key]).filter((v) => NutritionVisual.known(v)).map(Number);
        return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : null;
      };
      return { ...entry, count, last: entry.times.at(-1).date, tally, good, low, usualKind,
        kcal: energies.length ? Math.round(energies.reduce((a, b) => a + Number(b), 0) / energies.length) : null,
        carb: avg("carb"), addedSugar: avg("addedSugar"), fiber: avg("fiber"),
        period: entry.times.filter((t) => t.period).length };
    });
  }
  const feelingLabel = (id) => id === "afternoonSleepy" ? "下午犯困" : Journal.mealFeelings.find((item) => item.id === id)?.label ?? id;

  // ---- Monthly visual profile for Album calendar gazette ----
  const foodCategories = [
    { id: "veg", label: "蔬果沙拉", tone: "mint", re: /沙拉|蔬菜|青菜|生菜|西兰花|菠菜|番茄|西红柿|黄瓜|胡萝卜|芹菜|白菜|卷心菜|青椒|彩椒|茄子|菌|菇|豆角|秋葵|蔬/u, icon: "fiber" },
    { id: "protein", label: "蛋奶蛋白", tone: "lavender", re: /蛋|酸奶|牛奶|豆浆|豆腐|鸡胸|鸡肉|鸡腿|牛肉|猪肉|鱼|虾|三文鱼|海鲜|肉|排骨|牛排|蛋白|奶酪/u, icon: "pro" },
    { id: "grain", label: "谷物主食", tone: "amber", re: /饭团|米饭|杂粮|燕麦|全麦|吐司|面包|三明治|面|粉|饺子|包子|馒头|红薯|玉米|土豆|粥|饭|主食|汉堡|披萨/u, icon: "carb" },
    { id: "drink", label: "咖啡饮品", tone: "peach", re: /拿铁|咖啡|美式|奶茶|茶|果汁|可乐|饮|汽水|柠檬水|豆奶/u, icon: "snack" },
    { id: "fruit", label: "水果加餐", tone: "sky", re: /苹果|香蕉|橙子|橘子|蓝莓|草莓|猕猴桃|西瓜|葡萄|梨|桃|柚|芒果|水果|坚果/u, icon: "light" }
  ];

  function classifyFood(item) {
    const name = String(item?.name ?? "");
    for (const cat of foodCategories) if (cat.re.test(name)) return cat;
    const n = item?.nutrients ?? {};
    const pro = Number(n.pro ?? 0), carb = Number(n.carb ?? 0);
    if (pro >= 15 && pro * 4 >= carb * 2) return foodCategories[1];
    if (carb >= 25) return foodCategories[2];
    return { id: "other", label: "家常美味", tone: "peach", icon: "lunch" };
  }

  function buildCurve(series, mode) {
    const valid = series.filter((d) => mode === "meals" ? d.meals > 0 : d.kcal > 0);
    if (!valid.length) return null;
    const W = 340, H = 96, padL = 12, padR = 12, padT = 26, padB = 18;
    const vals = valid.map((d) => mode === "meals" ? d.meals : d.kcal);
    const maxV = Math.max(...vals, mode === "meals" ? 3 : 800);
    const minV = mode === "meals" ? 0 : Math.max(0, Math.min(...vals) * 0.65);
    const span = Math.max(1, maxV - minV);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const daySpan = Math.max(1, series.length - 1);
    const xOf = (dayIdx) => padL + (dayIdx / daySpan) * (W - padL - padR);
    const yOf = (v) => padT + (1 - (v - minV) / span) * (H - padT - padB);

    const pts = valid.map((d) => ({
      x: Math.round(xOf(d.dayNum - 1) * 10) / 10,
      y: Math.round(yOf(mode === "meals" ? d.meals : d.kcal) * 10) / 10,
      date: d.date,
      dayNum: d.dayNum,
      meals: d.meals,
      kcal: d.kcal,
      tone: d.stateTone ?? "none"
    }));

    let linePath = "";
    let areaPath = "";
    if (pts.length === 1) {
      const p = pts[0];
      linePath = `M ${p.x - 18} ${p.y} L ${p.x + 18} ${p.y}`;
      areaPath = `M ${p.x - 18} ${p.y} L ${p.x + 18} ${p.y} L ${p.x + 18} ${H - padB + 8} L ${p.x - 18} ${H - padB + 8} Z`;
    } else {
      linePath = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1], curr = pts[i];
        const cx = Math.round(((prev.x + curr.x) / 2) * 10) / 10;
        linePath += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
      }
      areaPath = `${linePath} L ${pts.at(-1).x} ${H - padB + 8} L ${pts[0].x} ${H - padB + 8} Z`;
    }

    const avgY = Math.round(yOf(avg) * 10) / 10;
    const avgLabel = mode === "meals"
      ? `月均 ${(Math.round(avg * 10) / 10)} 餐/天`
      : `月均 ${Math.round(avg)} kcal`;

    // Peak point for highlight callout
    let peak = pts[0];
    for (const p of pts) {
      if ((mode === "meals" ? p.meals : p.kcal) > (mode === "meals" ? peak.meals : peak.kcal)) peak = p;
    }
    const peakText = `${Number(peak.date.slice(5, 7))}.${Number(peak.date.slice(8))} 最丰盛 · ${peak.meals}餐`;
    const pillW = Math.min(132, Math.max(106, peakText.length * 8.2));
    const pillX = Math.max(padL, Math.min(W - padR - pillW, Math.round(peak.x - pillW / 2)));

    const lastDay = series.length;
    const tickDays = [1, Math.round(lastDay * 0.25), Math.round(lastDay * 0.5), Math.round(lastDay * 0.75), lastDay];
    const ticks = [...new Set(tickDays)].map((d) => ({
      x: Math.round(xOf(d - 1) * 10) / 10,
      label: d + "日",
      anchor: d === 1 ? "start" : d === lastDay ? "end" : "middle"
    }));

    return { linePath, areaPath, avgY, avgLabel, pts, peak, peakText, pillX, pillW, ticks, count: valid.length };
  }

  function monthProfile(month) {
    const next = Journal.addMonths(month, 1);
    const endOfMonth = Journal.addDays(next, -1);
    const toDate = endOfMonth < Journal.today ? endOfMonth : Journal.today;
    const monthNumber = Number(month.slice(5, 7));

    const series = [];
    const catMap = new Map();
    const stateTally = new Map();
    let totalMeals = 0, loggedDays = 0;
    let sumCarb = 0, sumPro = 0, sumFat = 0;
    const heroStickers = [];
    const seenStickerNames = new Set();

    for (let date = month, idx = 1; date < next; date = Journal.addDays(date, 1), idx++) {
      const entry = Journal.day(date);
      const stateMeta = Journal.dayStateMeta ? Journal.dayStateMeta(date) : null;
      if (stateMeta) {
        const key = stateMeta.custom ? "custom:" + stateMeta.label : stateMeta.tone;
        const prev = stateTally.get(key) ?? { tone: stateMeta.tone, icon: stateMeta.icon, label: stateMeta.label, count: 0 };
        prev.count++;
        stateTally.set(key, prev);
      }
      if (entry.meals.length) {
        loggedDays++;
        totalMeals += entry.meals.length;
        if (entry.macroKnown[0]) sumCarb += entry.grams[0];
        if (entry.macroKnown[1]) sumPro += entry.grams[1];
        if (entry.macroKnown[2]) sumFat += entry.grams[2];
        const groups = FoodStickers.groups(entry.meals, date, "album");
        for (const group of groups) {
          const items = group.foods.length ? group.foods : [{ name: group.name, hasSticker: false, nutrients: {} }];
          for (const item of items) {
            const cat = classifyFood(item);
            const cur = catMap.get(cat.id) ?? { ...cat, count: 0, sticker: null, photo: "" };
            cur.count++;
            if (item.hasSticker && !cur.sticker) cur.sticker = item;
            else if (!cur.photo && item.photo) cur.photo = item.photo;
            catMap.set(cat.id, cur);
            if (item.hasSticker && !seenStickerNames.has(item.name) && heroStickers.length < 3) {
              seenStickerNames.add(item.name);
              heroStickers.push(item);
            }
          }
        }
      }
      series.push({
        date, dayNum: idx, meals: entry.meals.length, kcal: entry.kcal,
        stateTone: stateMeta?.tone ?? null
      });
    }

    const categories = [...catMap.values()].sort((a, b) => b.count - a.count).slice(0, 5);
    const totalMacroKcal = sumCarb * 4 + sumPro * 4 + sumFat * 9;
    let macros = null;
    if (totalMacroKcal > 0) {
      const carb = Math.round((sumCarb * 4 / totalMacroKcal) * 100);
      const pro = Math.round((sumPro * 4 / totalMacroKcal) * 100);
      const fat = Math.max(0, 100 - carb - pro);
      let dominant = { key: "balanced", label: "营养均衡", badge: "三项均衡" };
      if (pro >= 26) dominant = { key: "pro", label: "蛋白质", badge: "本月最强 · 蛋白质" };
      else if (carb >= 52) dominant = { key: "carb", label: "碳水", badge: "能量主力 · 碳水" };
      else if (fat >= 34) dominant = { key: "fat", label: "脂肪", badge: "本月偏高 · 脂肪" };
      macros = { carb, pro, fat, dominant };
    }

    const topCat = categories[0] ?? null;
    const goodStateDays = [...stateTally.values()]
      .filter((s) => s.tone === "light" || s.tone === "spirit")
      .reduce((a, b) => a + b.count, 0);

    // Fun, warm diet persona title
    let title = "认真吃饭记录家";
    if (macros?.dominant.key === "pro" || topCat?.id === "protein") title = "轻盈蛋白星人";
    else if (topCat?.id === "veg") title = "蔬果小花园主";
    else if (topCat?.id === "grain" && (macros?.carb ?? 0) >= 50) title = "碳水快乐派";
    else if (topCat?.id === "drink") title = "咖啡续命艺术家";
    else if (topCat?.id === "fruit") title = "鲜果元气派";
    else if (macros?.dominant.key === "balanced" && loggedDays >= 3) title = "均衡好好吃星人";

    const descParts = [];
    if (topCat) descParts.push(`这个月最常吃${topCat.label}`);
    if (macros?.dominant.key === "pro") descParts.push("蛋白质占比表现突出");
    else if (macros?.dominant.key === "balanced") descParts.push("碳水、蛋白与脂肪搭配很稳");
    if (goodStateDays > 0) descParts.push(`有 ${goodStateDays} 天身体都觉得轻盈或精神`);
    const desc = descParts.length
      ? descParts.join("，") + "。"
      : `这个月已经记下 ${totalMeals} 餐，继续顺手贴贴纸，本月画像会越来越丰富。`;

    const tags = [];
    if (topCat) tags.push({ tone: "green", text: "最常吃 · " + topCat.label });
    if (macros) tags.push({ tone: "purple", text: "最强营养 · " + macros.dominant.label });

    const statesList = [...stateTally.values()].sort((a, b) => b.count - a.count);
    const totalStateDays = statesList.reduce((a, b) => a + b.count, 0);

    // Best dish paired with good feeling/state for washi-tape note
    const monthFoods = foods(month, toDate);
    const bestDish = monthFoods
      .map((f) => {
        const goodTimes = f.times.filter((t) => t.state === "light" || t.state === "spirit" || t.feelings.some((id) => feelingTone(id) === "good")).length;
        return { name: f.name, count: f.count, goodTimes, rate: f.count ? Math.round((goodTimes / f.count) * 100) : 0 };
      })
      .filter((f) => f.goodTimes >= 1)
      .sort((a, b) => b.goodTimes - a.goodTimes || b.rate - a.rate)[0];

    const tapeNote = bestDish
      ? (bestDish.count >= 2
          ? `这个月吃「${bestDish.name}」的日子里，有 ${bestDish.rate}% 都觉得轻盈或舒服，身体很喜欢这组搭配。`
          : `吃「${bestDish.name}」那天状态不错，下次想不出吃什么时可以再来一份。`)
      : (totalStateDays > 0
          ? `这个月已经顺手记下 ${totalStateDays} 天身体状态，继续记录就能发现最让你轻盈的搭配。`
          : "在本周页点一下「今天感觉怎么样」，就能把饮食和身体状态串起来看。");

    return {
      hasData: totalMeals > 0 || totalStateDays > 0,
      monthNumber, totalMeals, loggedDays,
      persona: { title, desc, tags, stickers: heroStickers },
      curveKcal: buildCurve(series, "kcal"),
      curveMeals: buildCurve(series, "meals"),
      categories,
      macros,
      statesList,
      totalStateDays,
      tapeNote
    };
  }

  window.Insights = { week, movement, sugarWeek, review, refinedLunch, foods, feelingLabel, plainName, monthProfile };

  if (typeof customElements !== "undefined" && !customElements.get("album-rhythm-curve")) {
    const toneHex = { light: "#66BC8E", spirit: "#EBB044", ok: "#B8B0A4", sleepy: "#8B6EEB", puffy: "#649BD8", none: "#8B6EEB" };
    class AlbumRhythmCurve extends HTMLElement {
      static get observedAttributes() { return ["data-curve"]; }
      connectedCallback() { this.draw(); }
      attributeChangedCallback() { if (this.isConnected) this.draw(); }
      draw() {
        const raw = this.getAttribute("data-curve");
        if (!raw) { this.innerHTML = ""; return; }
        let c;
        try { c = JSON.parse(raw); } catch { this.innerHTML = ""; return; }
        if (!c || !c.pts || !c.pts.length) { this.innerHTML = ""; return; }
        const uid = "rc" + Math.random().toString(36).slice(2, 7);
        const avgLabelY = c.avgY < 34 ? c.avgY + 12 : c.avgY - 5;
        const dots = c.pts.map((p) => {
          const isPeak = p.date === c.peak.date && c.pts.length > 1;
          const fill = isPeak ? "#7859E8" : (toneHex[p.tone] || "#8B6EEB");
          const stroke = isPeak ? "#FFFFFF" : "#F3F2EF";
          return `<circle cx="${p.x}" cy="${p.y}" r="${isPeak ? 4.8 : 3.3}" fill="${fill}" stroke="${stroke}" stroke-width="${isPeak ? 2.2 : 1.8}"/>`;
        }).join("");
        const ticks = c.ticks.map((t) =>
          `<text x="${t.x}" y="109" text-anchor="${t.anchor}" font-size="9.5" font-weight="600" fill="#9B9389">${t.label}</text>`
        ).join("");
        const peakHtml = c.pts.length >= 2
          ? `<g transform="translate(${c.pillX}, 2)"><rect x="0" y="0" width="${c.pillW}" height="19" rx="9.5" fill="#262421"/><text x="${c.pillW / 2}" y="12.6" text-anchor="middle" font-size="9.2" font-weight="700" fill="#FAF8F4">${c.peakText}</text></g>`
          : "";
        this.innerHTML = `<svg viewBox="0 0 340 114" width="100%" height="114" role="img" aria-label="本月饮食节奏曲线" style="display:block;overflow:visible;">
          <defs>
            <linearGradient id="${uid}f" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#8B6EEB" stop-opacity="0.26"/>
              <stop offset="68%" stop-color="#76C79B" stop-opacity="0.09"/>
              <stop offset="100%" stop-color="#76C79B" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="${uid}s" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#66BC8E"/>
              <stop offset="52%" stop-color="#7859E8"/>
              <stop offset="100%" stop-color="#EBB044"/>
            </linearGradient>
          </defs>
          <line x1="10" y1="${c.avgY}" x2="330" y2="${c.avgY}" stroke="#D8D0C4" stroke-width="1.2" stroke-dasharray="4 4"/>
          <text x="12" y="${avgLabelY}" text-anchor="start" font-size="9.2" font-weight="700" fill="#9A9186">${c.avgLabel}</text>
          <path d="${c.areaPath}" fill="url(#${uid}f)"/>
          <path d="${c.linePath}" fill="none" stroke="url(#${uid}s)" stroke-width="2.8" stroke-linecap="round"/>
          ${dots}
          ${peakHtml}
          ${ticks}
        </svg>`;
      }
    }
    customElements.define("album-rhythm-curve", AlbumRhythmCurve);
  }
})();
