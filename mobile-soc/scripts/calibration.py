"""Deterministic coordinate transformation for model-estimated curves."""

def calibrate_points(points, p_scale, s_scale, p_clip):
    q = sorted(points)
    p_lim = q[-1][0] * p_clip
    pts = [[round(x * p_scale, 4), round(y * s_scale, 4)] for x, y in q if x <= p_lim + 1e-9]
    if len(pts) < 2 and len(q) >= 2:
        pts = [[round(q[0][0]*p_scale, 4), round(q[0][1]*s_scale, 4)],
               [round(q[-1][0]*p_clip*p_scale, 4), round(q[-1][1]*s_scale, 4)]]
    elif len(q) == 1:
        pts = [[round(q[0][0]*p_scale, 4), round(q[0][1]*s_scale, 4)]]
    # thin dense curves to at most 30 evenly indexed points; not an error bound
    if len(pts) > 32:
        idxs = sorted({0, len(pts)-1} | {round(i*(len(pts)-1)/29) for i in range(30)})
        pts = [pts[i] for i in idxs]
    return pts

def describe_method(curves):
    groups = {}
    for curve in curves:
        meta = curve['meta']
        c = meta['calibration']
        key = (c['donor'], c['donorTest'], c['powerScale'], c['scoreScale'], c['powerClip'])
        groups.setdefault(key, []).append(f"{curve['test']}/{meta.get('coreGroup') or meta.get('coreName') or '整芯片'}")
    parts = []
    for (donor, test, p, score, clip), targets in groups.items():
        parts.append(f"{'、'.join(dict.fromkeys(targets))} ← {donor} {test}：功耗 ×{p:.3f}；性能 ×{score:.3f}；母本功耗上限比例 {clip:.3f}")
    return ('模型估算，非目标芯片该负载逐点功耗实测。下列系数为生成模型假设，非独立测得的功耗比；'
            '截断不足两点时以缩放后的首尾点构造估算端点；外部跑分仅作为参考锚点，尚无独立曲线误差验证。' + '。'.join(parts) + '。')
