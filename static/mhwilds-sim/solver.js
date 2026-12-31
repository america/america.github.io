/**
 * Browser & Node.js MILP solver for Monster Hunter Wilds Skill Simulator using HiGHS WASM.
 * License: GNU GPL v3
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MHWildsSolver = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PARTS = ["head", "body", "arm", "waist", "leg"];
  const RES_SKILL_MAP = {
    fire: "火耐性",
    water: "水耐性",
    thunder: "雷耐性",
    ice: "氷耐性",
    dragon: "龍耐性",
  };
  const SLOT_W = [10, 30, 100]; // lv1, lv2, lv3

  function normText(s) {
    return (s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/Ⅰ/g, "1")
      .replace(/Ⅱ/g, "2")
      .replace(/Ⅲ/g, "3")
      .replace(/Ⅳ/g, "4")
      .replace(/Ⅴ/g, "5");
  }

  function resSkillBonus(lv) {
    if (lv >= 3) return 20;
    if (lv === 2) return 12;
    if (lv === 1) return 6;
    return 0;
  }

  function getArmorSlots(armor, useTranscend) {
    if (useTranscend && Array.isArray(armor.transcend_slots)) {
      return armor.transcend_slots;
    }
    return armor.slots || [0, 0, 0];
  }

  function countSlots(slots) {
    let c1 = 0, c2 = 0, c3 = 0;
    for (const s of slots || []) {
      if (s === 1) c1++;
      else if (s === 2) c2++;
      else if (s === 3) c3++;
    }
    return [c1, c2, c3];
  }

  function computeFreeSlots(availCounts, usedDecos) {
    let [c1, c2, c3] = availCounts;
    const sizes = [];
    for (const { deco, count } of usedDecos) {
      for (let i = 0; i < count; i++) sizes.push(deco.size);
    }
    sizes.sort((a, b) => b - a);
    for (const sz of sizes) {
      if (sz === 3) c3--;
      else if (sz === 2) {
        if (c2 > 0) c2--;
        else c3--;
      } else if (sz === 1) {
        if (c1 > 0) c1--;
        else if (c2 > 0) c2--;
        else c3--;
      }
    }
    return { lv1: Math.max(0, c1), lv2: Math.max(0, c2), lv3: Math.max(0, c3) };
  }

  function filterDominatedArmors(pieces, reqSkills, sortBy, resKeys, useTranscend) {
    if (pieces.length <= 20) return pieces;
    const best = new Map();
    for (const p of pieces) {
      const sk = reqSkills.map((s) => p.skills[s] || 0).join(",");
      const [c1, c2, c3] = countSlots(getArmorSlots(p, useTranscend));
      const cap = `${c3},${c3 + c2},${c3 + c2 + c1}`;
      const rv = resKeys.map((k) => p.res[k] || 0).join(",");
      const key = `${sk}|${cap}|${rv}`;
      const prev = best.get(key);
      if (!prev) {
        best.set(key, p);
      } else if (RES_SKILL_MAP[sortBy]) {
        const a = (p.res[sortBy] || 0) * 10000 + (p.max_def || 0);
        const b = (prev.res[sortBy] || 0) * 10000 + (prev.max_def || 0);
        if (a > b) best.set(key, p);
      } else if ((p.max_def || 0) > (prev.max_def || 0)) {
        best.set(key, p);
      }
    }
    return Array.from(best.values());
  }

  function filterDominatedCharms(charms, reqSkills) {
    const best = new Map();
    for (const c of charms) {
      const sk = reqSkills.map((s) => c.skills[s] || 0);
      const [ac1, ac2, ac3] = countSlots(c.armor_slots);
      const [wc1, wc2, wc3] = countSlots(c.weapon_slots);
      const hasAny = sk.some((v) => v > 0) || ac1 + ac2 + ac3 + wc1 + wc2 + wc3 > 0;
      if (!hasAny) continue;
      const key = `${sk.join(",")}|${ac3},${ac3 + ac2},${ac3 + ac2 + ac1}|${wc3},${wc3 + wc2},${wc3 + wc2 + wc1}`;
      const prev = best.get(key);
      if (!prev || (c.is_custom && !prev.is_custom)) {
        best.set(key, c);
      }
    }
    return Array.from(best.values());
  }

  function formatExpr(terms) {
    if (!terms.length) return "0";
    let out = "";
    for (let i = 0; i < terms.length; i++) {
      const [coef, name] = terms[i];
      if (coef === 0) continue;
      const sign = coef >= 0 ? (out ? " + " : "") : (out ? " - " : "-");
      const abs = Math.abs(coef);
      const cStr = Number.isInteger(abs) ? String(abs) : abs.toFixed(4);
      out += `${sign}${cStr === "1" ? "" : cStr + " "}${name}`;
    }
    return out || "0";
  }

  function buildSkillIndex(meta) {
    const byName = {};
    const alias = {};
    for (const s of meta.skills) {
      byName[s.name] = s;
      alias[normText(s.name)] = s.name;
      for (const th of s.thresholds || []) {
        alias[normText(th.name)] = s.name;
      }
    }
    return { byName, alias };
  }

  function resolveSkill(idx, raw) {
    if (idx.byName[raw]) return raw;
    const n = normText(raw);
    return idx.alias[n] || null;
  }

  function formatActivatedSeries(skillByName, totalSkills) {
    const out = [];
    for (const [sname, pts] of Object.entries(totalSkills)) {
      const info = skillByName[sname];
      if (!info || !info.is_series_or_group) continue;
      let best = null;
      for (const th of info.thresholds || []) {
        if (pts >= th.points) best = th;
      }
      if (best) {
        out.push({
          skill: sname,
          points: pts,
          activated: best.name,
          required: best.points,
          category: info.category,
        });
      }
    }
    return out;
  }

  function solveBuild(highs, meta, req, extraCharms, ownedDecos) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const warnings = [];
    const sIdx = buildSkillIndex(meta);

    const reqSkills = {};
    for (const [raw, lv] of Object.entries(req.skills || {})) {
      if (lv <= 0) continue;
      const r = resolveSkill(sIdx, raw);
      if (!r) {
        warnings.push(`不明なスキルをスキップしました: ${raw}`);
        continue;
      }
      reqSkills[r] = Math.min(Number(lv), sIdx.byName[r].max_level);
    }

    const weaponSkills = {};
    for (const [raw, lv] of Object.entries(req.weapon_skills || {})) {
      if (lv <= 0) continue;
      const r = resolveSkill(sIdx, raw);
      if (r) weaponSkills[r] = (weaponSkills[r] || 0) + Number(lv);
    }

    const activeMinRes = {};
    for (const [k, v] of Object.entries(req.min_res || {})) {
      if (RES_SKILL_MAP[k] && v !== null && v !== undefined && String(v).trim() !== "") {
        activeMinRes[k] = Number(v);
      }
    }
    const resKeys = Object.keys(activeMinRes).sort();
    const reqSkillList = Object.keys(reqSkills);
    const resSkillNames = resKeys.map((k) => RES_SKILL_MAP[k]);
    const relevantSkills = Array.from(new Set([...reqSkillList, ...resSkillNames]));

    const excludeNorms = (req.exclude_keywords || []).map(normText).filter(Boolean);
    const isExcluded = (name) => {
      const n = normText(name);
      return excludeNorms.some((kw) => n.includes(kw));
    };

    const useTranscend = Boolean(req.use_transcend_slots);
    const minRarity = req.min_rarity || 5;
    const allowOneset = Boolean(req.allow_oneset);
    const sortBy = req.sort_by || "slots";

    // Candidate armors
    const candidates = {};
    for (const part of PARTS) {
      const fixedName = req.fixed_armors && req.fixed_armors[part];
      if (fixedName) {
        const nf = normText(fixedName);
        const found = (meta.armors[part] || []).find((p) => p.name === fixedName || normText(p.name) === nf);
        if (!found) {
          warnings.push(`固定防具が見つかりません (${part}): ${fixedName}`);
          return { results: [], elapsed_ms: 0, warnings };
        }
        candidates[part] = [found];
      } else {
        const pool = (meta.armors[part] || []).filter(
          (p) => p.rarity >= minRarity && (allowOneset || !p.is_oneset) && !isExcluded(p.name)
        );
        if (!pool.length) {
          warnings.push(`候補防具がありません (${part})`);
          return { results: [], elapsed_ms: 0, warnings };
        }
        candidates[part] = filterDominatedArmors(pool, relevantSkills, sortBy, resKeys, useTranscend);
      }
    }

    // Candidate charms
    const allCharms = [...(extraCharms || []), ...(meta.charms || [])];
    let charmCandidates = [];
    if (req.no_charm) {
      charmCandidates = [];
    } else if (req.fixed_charm) {
      const nf = normText(req.fixed_charm);
      const found = allCharms.find((c) => c.name === req.fixed_charm || normText(c.name) === nf);
      if (!found) {
        warnings.push(`固定護石が見つかりません: ${req.fixed_charm}`);
        return { results: [], elapsed_ms: 0, warnings };
      }
      charmCandidates = [found];
    } else {
      charmCandidates = filterDominatedCharms(
        allCharms.filter((c) => !isExcluded(c.name)),
        relevantSkills
      );
    }

    // Decorations
    const exclDecoNorms = new Set((req.excluded_decos || []).map(normText).filter(Boolean));
    const ownedNorms = {};
    for (const [k, v] of Object.entries(ownedDecos || {})) {
      if (v > 0) ownedNorms[normText(k)] = Number(v);
    }
    const useOwnedOnly = Boolean(req.use_owned_decos_only);
    const decoMax = (d, defMax) => {
      const nd = normText(d.name);
      if (exclDecoNorms.has(nd)) return 0;
      if (useOwnedOnly) return Math.max(0, Math.min(defMax, ownedNorms[nd] || 0));
      return defMax;
    };

    const relSkillSet = new Set(relevantSkills);
    const relArmorDecos = (meta.decos || []).filter(
      (d) => d.slot_type === 0 && Object.keys(d.skills).some((s) => relSkillSet.has(s)) && decoMax(d, 15) > 0
    );
    const relWeaponDecos = (meta.decos || []).filter(
      (d) => d.slot_type === 1 && Object.keys(d.skills).some((s) => relSkillSet.has(s)) && decoMax(d, 6) > 0
    );

    // Build LP sections
    const objTerms = [];
    const constraints = [];
    const bounds = [];
    const binaries = [];
    const generals = [];

    for (let pi = 0; pi < PARTS.length; pi++) {
      const part = PARTS[pi];
      const partTerms = [];
      candidates[part].forEach((p, i) => {
        const vname = `a${pi}_${i}`;
        binaries.push(vname);
        partTerms.push([1, vname]);
        const [c1, c2, c3] = countSlots(getArmorSlots(p, useTranscend));
        const slotVal = c1 * SLOT_W[0] + c2 * SLOT_W[1] + c3 * SLOT_W[2];
        let val;
        if (sortBy === "defense") val = (p.max_def || 0) * 100 + slotVal * 0.5;
        else if (RES_SKILL_MAP[sortBy]) val = (p.res[sortBy] || 0) * 500 + slotVal + (p.max_def || 0) * 0.1;
        else val = slotVal * 10 + (p.max_def || 0) * 0.05;
        objTerms.push([-val, vname]);
      });
      constraints.push(` p_${part}: ${formatExpr(partTerms)} = 1`);
    }

    if (charmCandidates.length) {
      const cTerms = [];
      charmCandidates.forEach((ch, i) => {
        const vname = `c_${i}`;
        binaries.push(vname);
        cTerms.push([1, vname]);
        const [ac1, ac2, ac3] = countSlots(ch.armor_slots);
        const [wc1, wc2, wc3] = countSlots(ch.weapon_slots);
        const sv = (ac1 + wc1) * SLOT_W[0] + (ac2 + wc2) * SLOT_W[1] + (ac3 + wc3) * SLOT_W[2];
        const val = sv * 10 + (ch.is_custom ? 0.01 : 0);
        if (val !== 0) objTerms.push([-val, vname]);
      });
      constraints.push(` ch_lim: ${formatExpr(cTerms)} ${req.fixed_charm ? "=" : "<="} 1`);
    }

    const DECO_COST = { 1: SLOT_W[0] * 10 + 0.5, 2: SLOT_W[1] * 10 + 0.5, 3: SLOT_W[2] * 10 + 0.5 };
    relArmorDecos.forEach((d, i) => {
      const vname = `ad_${i}`;
      generals.push(vname);
      bounds.push(` 0 <= ${vname} <= ${decoMax(d, 15)}`);
      objTerms.push([DECO_COST[d.size], vname]);
    });
    relWeaponDecos.forEach((d, i) => {
      const vname = `wd_${i}`;
      generals.push(vname);
      bounds.push(` 0 <= ${vname} <= ${decoMax(d, 6)}`);
      objTerms.push([DECO_COST[d.size], vname]);
    });

    // Armor slot capacity constraints
    for (const minSz of [3, 2, 1]) {
      const terms = [];
      for (let pi = 0; pi < PARTS.length; pi++) {
        candidates[PARTS[pi]].forEach((p, i) => {
          const av = getArmorSlots(p, useTranscend).filter((s) => s >= minSz).length;
          if (av) terms.push([av, `a${pi}_${i}`]);
        });
      }
      charmCandidates.forEach((ch, i) => {
        const av = (ch.armor_slots || []).filter((s) => s >= minSz).length;
        if (av) terms.push([av, `c_${i}`]);
      });
      relArmorDecos.forEach((d, i) => {
        if (d.size >= minSz) terms.push([-1, `ad_${i}`]);
      });
      if (terms.length) constraints.push(` aslot_${minSz}: ${formatExpr(terms)} >= 0`);
    }

    // Weapon slot capacity constraints
    const wSlots = (req.weapon_slots || [0, 0, 0]).map(Number);
    for (const minSz of [3, 2, 1]) {
      const wAvail = wSlots.filter((s) => s >= minSz).length;
      const terms = [];
      charmCandidates.forEach((ch, i) => {
        const av = (ch.weapon_slots || []).filter((s) => s >= minSz).length;
        if (av) terms.push([av, `c_${i}`]);
      });
      relWeaponDecos.forEach((d, i) => {
        if (d.size >= minSz) terms.push([-1, `wd_${i}`]);
      });
      if (terms.length) constraints.push(` wslot_${minSz}: ${formatExpr(terms)} >= ${-wAvail}`);
    }

    // Required skill constraints
    reqSkillList.forEach((sname, si) => {
      const needed = reqSkills[sname] - (weaponSkills[sname] || 0);
      if (needed <= 0) return;
      const terms = [];
      for (let pi = 0; pi < PARTS.length; pi++) {
        candidates[PARTS[pi]].forEach((p, i) => {
          const pts = p.skills[sname] || 0;
          if (pts) terms.push([pts, `a${pi}_${i}`]);
        });
      }
      charmCandidates.forEach((ch, i) => {
        const pts = ch.skills[sname] || 0;
        if (pts) terms.push([pts, `c_${i}`]);
      });
      relArmorDecos.forEach((d, i) => {
        const pts = d.skills[sname] || 0;
        if (pts) terms.push([pts, `ad_${i}`]);
      });
      relWeaponDecos.forEach((d, i) => {
        const pts = d.skills[sname] || 0;
        if (pts) terms.push([pts, `wd_${i}`]);
      });
      if (!terms.length) {
        // Impossible to satisfy
        constraints.push(` sk_${si}: a0_0 <= -1`);
      } else {
        constraints.push(` sk_${si}: ${formatExpr(terms)} >= ${needed}`);
      }
    });

    // Minimum elemental resistance constraints
    for (const rk of resKeys) {
      const minVal = activeMinRes[rk];
      const sname = RES_SKILL_MAP[rk];
      const b1 = `rb_${rk}_1`, b2 = `rb_${rk}_2`, b3 = `rb_${rk}_3`;
      binaries.push(b1, b2, b3);
      const wPts = weaponSkills[sname] || 0;
      const linkTerms = [[-1, b1], [-1, b2], [-1, b3]];
      for (let pi = 0; pi < PARTS.length; pi++) {
        candidates[PARTS[pi]].forEach((p, i) => {
          const pts = p.skills[sname] || 0;
          if (pts) linkTerms.push([pts, `a${pi}_${i}`]);
        });
      }
      charmCandidates.forEach((ch, i) => {
        const pts = ch.skills[sname] || 0;
        if (pts) linkTerms.push([pts, `c_${i}`]);
      });
      relArmorDecos.forEach((d, i) => {
        const pts = d.skills[sname] || 0;
        if (pts) linkTerms.push([pts, `ad_${i}`]);
      });
      relWeaponDecos.forEach((d, i) => {
        const pts = d.skills[sname] || 0;
        if (pts) linkTerms.push([pts, `wd_${i}`]);
      });
      constraints.push(` rlink_${rk}: ${formatExpr(linkTerms)} >= ${-wPts}`);
      constraints.push(` rord1_${rk}: ${b1} - ${b2} >= 0`);
      constraints.push(` rord2_${rk}: ${b2} - ${b3} >= 0`);

      const resTerms = [[6, b1], [6, b2], [8, b3]];
      for (let pi = 0; pi < PARTS.length; pi++) {
        candidates[PARTS[pi]].forEach((p, i) => {
          const rv = p.res[rk] || 0;
          if (rv) resTerms.push([rv, `a${pi}_${i}`]);
        });
      }
      constraints.push(` rmin_${rk}: ${formatExpr(resTerms)} >= ${minVal}`);
    }

    // Solve iteratively with no-good cuts
    const results = [];
    const maxResults = Math.max(1, Math.min(req.max_results || 15, 40));
    const cuts = [];
    const nowFn = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

    for (let iter = 0; iter < maxResults; iter++) {
      if (nowFn() - t0 > 9000) {
        warnings.push("検索時間が上限に達したため途中で打ち切りました。");
        break;
      }
      const lp = [
        "Minimize",
        ` obj: ${formatExpr(objTerms)}`,
        "Subject To",
        ...constraints,
        ...cuts,
        ...(bounds.length ? ["Bounds", ...bounds] : []),
        ...(generals.length ? ["General", " " + generals.join(" ")] : []),
        ...(binaries.length ? ["Binary", " " + binaries.join(" ")] : []),
        "End",
      ].join("\n");

      let sol;
      try {
        sol = highs.solve(lp, { output_flag: false, time_limit: 3.0 });
      } catch (e) {
        warnings.push(`ソルバーエラー: ${e.message || e}`);
        break;
      }
      if (!sol || sol.Status !== "Optimal") break;

      const cols = sol.Columns || {};
      const valOf = (name) => Math.round((cols[name] && cols[name].Primal) || 0);

      const chosenArmors = {};
      const chosenVars = [];
      for (let pi = 0; pi < PARTS.length; pi++) {
        const part = PARTS[pi];
        let picked = 0;
        for (let i = 0; i < candidates[part].length; i++) {
          if (valOf(`a${pi}_${i}`) === 1) {
            picked = i;
            break;
          }
        }
        chosenArmors[part] = candidates[part][picked];
        chosenVars.push(`a${pi}_${picked}`);
      }

      let chosenCharm = null;
      for (let i = 0; i < charmCandidates.length; i++) {
        if (valOf(`c_${i}`) === 1) {
          chosenCharm = charmCandidates[i];
          chosenVars.push(`c_${i}`);
          break;
        }
      }

      const usedArmorDecos = [];
      relArmorDecos.forEach((d, i) => {
        const cnt = valOf(`ad_${i}`);
        if (cnt > 0) usedArmorDecos.push({ deco: d, count: cnt });
      });
      const usedWeaponDecos = [];
      relWeaponDecos.forEach((d, i) => {
        const cnt = valOf(`wd_${i}`);
        if (cnt > 0) usedWeaponDecos.push({ deco: d, count: cnt });
      });

      // Aggregate totals
      const totalSkills = Object.assign({}, weaponSkills);
      let baseDef = 0, maxDef = 0, transDef = 0;
      const resSum = { fire: 0, water: 0, thunder: 0, ice: 0, dragon: 0 };
      const ac = [0, 0, 0];
      const wc = countSlots(wSlots);

      for (const part of PARTS) {
        const p = chosenArmors[part];
        baseDef += p.base_def || 0;
        maxDef += p.max_def || 0;
        transDef += p.transcend_def || 0;
        for (const k of Object.keys(resSum)) resSum[k] += p.res[k] || 0;
        const [c1, c2, c3] = countSlots(getArmorSlots(p, useTranscend));
        ac[0] += c1; ac[1] += c2; ac[2] += c3;
        for (const [s, v] of Object.entries(p.skills || {})) {
          totalSkills[s] = (totalSkills[s] || 0) + v;
        }
      }

      if (chosenCharm) {
        const [ac1, ac2, ac3] = countSlots(chosenCharm.armor_slots);
        ac[0] += ac1; ac[1] += ac2; ac[2] += ac3;
        const [wc1, wc2, wc3] = countSlots(chosenCharm.weapon_slots);
        wc[0] += wc1; wc[1] += wc2; wc[2] += wc3;
        for (const [s, v] of Object.entries(chosenCharm.skills || {})) {
          totalSkills[s] = (totalSkills[s] || 0) + v;
        }
      }

      for (const { deco, count } of [...usedArmorDecos, ...usedWeaponDecos]) {
        for (const [s, v] of Object.entries(deco.skills || {})) {
          totalSkills[s] = (totalSkills[s] || 0) + v * count;
        }
      }

      const cappedSkills = {};
      for (const [s, v] of Object.entries(totalSkills)) {
        const info = sIdx.byName[s];
        cappedSkills[s] = info && !info.is_series_or_group ? Math.min(v, info.max_level) : v;
      }

      for (const [rk, sname] of Object.entries(RES_SKILL_MAP)) {
        const lv = cappedSkills[sname] || 0;
        if (lv > 0) {
          resSum[rk] += resSkillBonus(lv);
          if (lv >= 3) { baseDef += 10; maxDef += 10; transDef += 10; }
        }
      }

      const freeArmor = computeFreeSlots(ac, usedArmorDecos);
      const freeWeapon = computeFreeSlots(wc, usedWeaponDecos);
      const activatedSeries = formatActivatedSeries(sIdx.byName, totalSkills);

      const armorsOut = {};
      for (const part of PARTS) {
        const a = chosenArmors[part];
        armorsOut[part] = {
          name: a.name,
          rarity: a.rarity,
          slots: getArmorSlots(a, useTranscend),
          skills: a.skills,
        };
      }

      results.push({
        armors: armorsOut,
        charm: chosenCharm
          ? {
              name: chosenCharm.name,
              skills: chosenCharm.skills,
              armor_slots: chosenCharm.armor_slots || [0, 0, 0],
              weapon_slots: chosenCharm.weapon_slots || [0, 0, 0],
              is_custom: Boolean(chosenCharm.is_custom),
            }
          : null,
        armor_decos: usedArmorDecos
          .sort((a, b) => b.deco.size - a.deco.size || a.deco.name.localeCompare(b.deco.name))
          .map(({ deco, count }) => ({ name: deco.name, size: deco.size, count, skills: deco.skills })),
        weapon_decos: usedWeaponDecos
          .sort((a, b) => b.deco.size - a.deco.size || a.deco.name.localeCompare(b.deco.name))
          .map(({ deco, count }) => ({ name: deco.name, size: deco.size, count, skills: deco.skills })),
        free_armor_slots: freeArmor,
        free_weapon_slots: freeWeapon,
        total_skills: cappedSkills,
        activated_series: activatedSeries,
        defense: { base: baseDef, max: maxDef, transcend: transDef },
        res: resSum,
      });

      cuts.push(` cut_${iter}: ${chosenVars.join(" + ")} <= ${chosenVars.length - 1}`);
    }

    return {
      elapsed_ms: Math.round((nowFn() - t0) * 10) / 10,
      count: results.length,
      warnings,
      results,
    };
  }

  function canAddViaFreeSlots(results, skillName, targetLv, decos, isWeapon) {
    const best = {};
    for (const d of decos) {
      const pts = d.skills[skillName] || 0;
      if (pts > (best[d.size] || 0)) best[d.size] = pts;
    }
    if (!Object.keys(best).length) return false;
    const p1 = best[1] || 0;
    const p2 = Math.max(p1, best[2] || 0);
    const p3 = Math.max(p2, best[3] || 0);
    for (const r of results) {
      const cur = r.total_skills[skillName] || 0;
      if (cur >= targetLv) return true;
      const f = isWeapon ? r.free_weapon_slots : r.free_armor_slots;
      if (f.lv1 * p1 + f.lv2 * p2 + f.lv3 * p3 >= targetLv - cur) return true;
    }
    return false;
  }

  function findMoreSkills(highs, meta, req, extraCharms, ownedDecos) {
    const nowFn = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    const t0 = nowFn();
    const baseResp = solveBuild(
      highs,
      meta,
      Object.assign({}, req, { sort_by: "slots", max_results: 5 }),
      extraCharms,
      ownedDecos
    );
    const warnings = [...(baseResp.warnings || [])];
    if (!baseResp.results.length) {
      warnings.push("現在の条件を満たす装備が存在しないため、追加スキルを検索できません。");
      return { elapsed_ms: Math.round((nowFn() - t0) * 10) / 10, count: 0, warnings, items: [] };
    }

    const sIdx = buildSkillIndex(meta);
    const resolvedReq = {};
    for (const [raw, lv] of Object.entries(req.skills || {})) {
      const r = resolveSkill(sIdx, raw);
      if (r && lv > 0) resolvedReq[r] = Math.min(Number(lv), sIdx.byName[r].max_level);
    }

    const exclNorms = new Set((req.excluded_decos || []).map(normText).filter(Boolean));
    const ownedNorms = {};
    for (const [k, v] of Object.entries(ownedDecos || {})) {
      if (v > 0) ownedNorms[normText(k)] = Number(v);
    }
    const useOwnedOnly = Boolean(req.use_owned_decos_only);
    const isDecoAvail = (d) => {
      const nd = normText(d.name);
      if (exclNorms.has(nd)) return false;
      if (useOwnedOnly) return (ownedNorms[nd] || 0) > 0;
      return true;
    };
    const availArmorDecos = (meta.decos || []).filter((d) => d.slot_type === 0 && isDecoAvail(d));
    const availWeaponDecos = (meta.decos || []).filter((d) => d.slot_type === 1 && isDecoAvail(d));

    const targets = [];
    for (const info of meta.skills) {
      const reqLv = resolvedReq[info.name] || 0;
      const alreadyLv = Math.min(...baseResp.results.map((r) => r.total_skills[info.name] || 0));
      const curLv = Math.max(reqLv, alreadyLv);
      if (curLv >= info.max_level) continue;
      if (info.is_series_or_group) {
        const nextTh = (info.thresholds || []).find((t) => t.points > curLv);
        if (nextTh) targets.push({ info, curLv, targetLv: nextTh.points, actName: nextTh.name });
      } else {
        targets.push({ info, curLv, targetLv: curLv + 1, actName: null });
      }
    }

    const found = [];
    const needsMilp = [];
    for (const t of targets) {
      if (baseResp.results.some((r) => (r.total_skills[t.info.name] || 0) >= t.targetLv)) {
        found.push({
          skill: t.info.name,
          category: t.info.category,
          is_weapon_skill: t.info.is_weapon_skill,
          is_series_or_group: t.info.is_series_or_group,
          current_level: t.curLv,
          next_level: t.targetLv,
          max_level: t.info.max_level,
          activated_name: t.actName,
        });
        continue;
      }
      if (!t.info.is_series_or_group) {
        const decos = t.info.is_weapon_skill ? availWeaponDecos : availArmorDecos;
        if (canAddViaFreeSlots(baseResp.results, t.info.name, t.targetLv, decos, t.info.is_weapon_skill)) {
          found.push({
            skill: t.info.name,
            category: t.info.category,
            is_weapon_skill: t.info.is_weapon_skill,
            is_series_or_group: t.info.is_series_or_group,
            current_level: t.curLv,
            next_level: t.targetLv,
            max_level: t.info.max_level,
            activated_name: t.actName,
          });
          continue;
        }
      }
      needsMilp.push(t);
    }

    for (const t of needsMilp) {
      if (nowFn() - t0 > 9000) {
        warnings.push("追加スキル検索が時間上限に達したため一部省略しました。");
        break;
      }
      const testSkills = Object.assign({}, resolvedReq);
      testSkills[t.info.name] = t.targetLv;
      const r = solveBuild(
        highs,
        meta,
        Object.assign({}, req, { skills: testSkills, sort_by: "slots", max_results: 1 }),
        extraCharms,
        ownedDecos
      );
      if (r.results.length) {
        found.push({
          skill: t.info.name,
          category: t.info.category,
          is_weapon_skill: t.info.is_weapon_skill,
          is_series_or_group: t.info.is_series_or_group,
          current_level: t.curLv,
          next_level: t.targetLv,
          max_level: t.info.max_level,
          activated_name: t.actName,
        });
      }
    }

    found.sort(
      (a, b) =>
        (a.current_level > 0 ? 0 : 1) - (b.current_level > 0 ? 0 : 1) ||
        a.category.localeCompare(b.category) ||
        a.skill.localeCompare(b.skill)
    );
    return {
      elapsed_ms: Math.round((nowFn() - t0) * 10) / 10,
      count: found.length,
      warnings,
      items: found,
    };
  }

  return { solveBuild, findMoreSkills, normText };
});
