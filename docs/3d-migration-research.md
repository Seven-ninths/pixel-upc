# 像素 UPC · 唐岛湾校区 3D 迁移调研

2026 年 12 月 13 日 · GitHub 源码阅读与本地基线

**建议保留一套学期模拟和道路数据，让 2D 与 3D 共用。** 最先验证南门到南教楼的通勤。人物、相机、地标、上课判定和游戏时钟在这条路上都能测到。第二条验证路线选图书馆东馆，覆盖弧形步行桥、建筑遮挡、地标互动和猫的跟随。

本文区分了本地测量、外部源码中的做法和拟采用的设计。尚未集成外部代码，也没有测得 3D 帧率。

## 一、本地检查改变了哪些优先级

### 1. 先校准赶课时间

当前 [game.js](../game.js) 的移动速度取决于地图宽度。读取 [campus-view.js](../campus-view.js) 生成的地图后，宽度为 842，每米 0.5 个地图单位。由此折算，普通行走约 58.94 米/秒，跑步约 117.88 米/秒，未骑车时的自动寻路约 79.15 米/秒。这些数字反映二维游戏的时间压缩。

用当前碰撞函数构建 [navigation.js](../navigation.js) 路网，从南门出生点依次调用 `route`，按相邻路点累加平面距离。每段从上一段实际终点出发。距离属于游戏数据估算，时间按连续移动计算，未计交互和停顿。

| 路段 | 路网长度 | 原自动寻路耗时 | 假设慢跑 3 米/秒 | 按建议倍率消耗的游戏时间 |
| --- | ---: | ---: | ---: | ---: |
| 南门 → 南教楼 | 326 米 | 4.1 秒 | 109 秒 | 5.4 分钟 |
| 南教楼 → 唐岛湾餐厅 | 241 米 | 3.1 秒 | 80 秒 | 4.0 分钟 |
| 唐岛湾餐厅 → 图书馆东馆 | 389 米 | 4.9 秒 | 130 秒 | 6.5 分钟 |
| 图书馆东馆 → 图书馆总馆 | 431 米 | 5.4 秒 | 144 秒 | 7.2 分钟 |

现有 [life.js](../life.js) 在 1× 下每 1.2 秒经过 1 个游戏分钟。若只把玩家改为 3 米/秒，第一段路会消耗约 91 个游戏分钟。建议原型先试**户外每 20 秒经过 1 个游戏分钟**，步行 1.6 米/秒、慢跑 3 米/秒、骑车 5.5 米/秒。南门至南教楼分别约消耗 10.2、5.4、3.0 个游戏分钟。普通学生已有的每游戏分钟 21 至 28.68 米行程也会自然换算成每秒约 1.05 至 1.43 米。

只在 3D 版试调户外基础倍率，保留原版节奏、暂停和倍率选项。用同一个时钟同步玩家课表、NPC 和生活指标。上课、吃饭、睡觉沿用原有活动结算，直接推进到目标时刻。可给长路程提供自愿选择的快速通勤，仍按相应交通方式的预计耗时结算，并检查是否迟到。上述参数需经过游玩测试。

### 2. 优先测试树木，再决定建筑是否减面

按 `outputs/唐岛湾校区.glb` 的节点统计每个图元的三角面。19 个“校园树木”分块共 538,800 面，占总计 655,571 面的 **82.2%**。最大的两块合计 324,576 面，占全校 49.5%。东馆曲线退台与屋顶花园为 20,361 面，南门双翼与校名石为 3,350 面。

- 先以原模型运行，分别记录南门、东馆、小黄山和课间的帧耗时、绘制次数、可见三角面及首屏时间。比较相同机位下原树木、隐藏树木、近细远简三个版本。面数占比不能直接推算帧率收益。
- 原模型有 627 个图元、178 个材质、131 张贴图。图元数与实际每帧绘制次数可能不同。只在副本上尝试资源去重及分块简化，保留地标、入口和分区边界。
- 树木按片区建模。要逐棵实例化，需先取得单树位置和可复用树型。首版优先给树木分块做远景简化。只让树干等实体阻挡人物，树冠不参与地面采样。

### 3. 已有课间人流，保留学生身份与日程

在内存中用现有路网创建 `PixelLife`，按自由漫游默认课表、晴天，从 07:00 到 21:00 每分钟调用 `seek`，读取人流统计。共 42 名有行程的学生和 1 名南门向导。表中的人数为全校逻辑统计，包含向导，未做镜头裁剪。个人课表和天气变化可改变结果。

| 时刻 | 时段 | 室外人数 | 移动中 | 排队中 |
| --- | --- | ---: | ---: | ---: |
| 08:43 | 上课 | 10 | 4 | 0 |
| 08:46 | 小课间 | 28 | 11 | 0 |
| 09:36 | 大课间 | 29 | 23 | 0 |
| 12:30 | 午餐 | 43 | 19 | 0 |
| 13:57 | 课前 | 37 | 28 | 6 |
| 17:35 | 下课 | 42 | 36 | 0 |

现有 41 辆车行驶在长江西路、江山南路、漓江西路和太行山路。3D 版先检查这四条路是否都在模型可见地面内。校内车道需另做通行标注，步行道继续供行人使用。

## 二、从 12 个 GitHub 项目中学到的实现方法

### 校园模型与地图

1. **[ai-campus-guide](https://github.com/xiaojie-sj/ai-campus-guide)** 在 [加载函数](https://github.com/xiaojie-sj/ai-campus-guide/blob/3ba86da128efe71ef6f3d937250a4f4632f70d3c/frontend/src/components/CampusScene.vue#L966-L1010) 中读取 GLB 节点的地点编号，失败时生成备用校园。[点选逻辑](https://github.com/xiaojie-sj/ai-campus-guide/blob/3ba86da128efe71ef6f3d937250a4f4632f70d3c/frontend/src/components/CampusScene.vue#L1684-L1703) 排除拖动后再向上寻找带地点编号的父节点。[绿化检查](https://github.com/xiaojie-sj/ai-campus-guide/blob/3ba86da128efe71ef6f3d937250a4f4632f70d3c/frontend/src/components/CampusScene.vue#L498-L554) 为道路、楼前、校门和球场留出空间。石大版可将东馆主体、屋顶和步行桥映射到同一地标，加载失败提供重试与返回 2D。补种树木前先做净空检查。
2. **[virtual-campus-guide-threejs](https://github.com/ClearloveLA/virtual-campus-guide-threejs)** 用[建筑锚点和 A*](https://github.com/ClearloveLA/virtual-campus-guide-threejs/blob/e2924bc26f1feab0bd055d1f8b75750e9b897209/src/utils/pathfinding.js#L101-L161) 求路线，再用[两层发光管线和移动标记](https://github.com/ClearloveLA/virtual-campus-guide-threejs/blob/e2924bc26f1feab0bd055d1f8b75750e9b897209/src/components/CampusScene.vue#L855-L925) 展示方向。它会在无路时返回两点直线。石大版只借鉴显示方式，沿用已经校准的入口。路径缺失时提示重选，转角平滑后逐段检查是否穿墙。路线按地形和桥面贴地显示。

### 操作手感、地面与镜头

3. **[Sketchbook](https://github.com/swift502/Sketchbook)** 将 [WASD 方向投影到镜头所在的水平面](https://github.com/swift502/Sketchbook/blob/master/src/ts/characters/Character.ts#L517-L547)，用[行走状态](https://github.com/swift502/Sketchbook/blob/master/src/ts/characters/character_states/Walk.ts#L10-L63)处理动作切换，并用[脚下射线](https://github.com/swift502/Sketchbook/blob/master/src/ts/characters/Character.ts#L763-L828)获得地面法线。项目已归档。可借鉴输入、动作和位移分开的思路，按碰撞后的真实位移驱动迈步，避免顶墙原地跑。
4. **[three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)** 的[角色样例](https://github.com/gkjohnson/three-mesh-bvh/blob/master/example/characterMovement.js#L342-L425) 用包围盒筛选附近几何面，计算胶囊与三角形的距离，再将角色推出障碍。首版沿用已有平面墙体滑动，单独对地面、桥面和坡道查高度。局部复杂转角再试胶囊碰撞。东馆桥下需限制可跨越的高度和地面连续性，防止直接吸到桥顶。
5. **[camera-controls](https://github.com/yomotsu/camera-controls)** 从镜头近裁剪面四角对应的偏移位置[发出四条检测射线](https://github.com/yomotsu/camera-controls/blob/dev/src/CameraControls.ts#L3037-L3067)，用最近命中距离限制镜头。沿墙和穿过南门时，镜头遇障先收近，离开时平滑恢复玩家原先选择的视距。把学生、猫和树叶排除在硬遮挡物之外。

### 同学、车辆与社交

6. **[campus-sim](https://github.com/dinakh2/campus-sim)** 模拟斯坦福校园通勤。[个体移动](https://github.com/dinakh2/campus-sim/blob/fd867d3163850d57ee71534eb2a58b8708e08b84/sim/agent.py#L103-L185) 根据路段耗时、缓冲和上课时间倒推何时出发。[空课规划](https://github.com/dinakh2/campus-sim/blob/fd867d3163850d57ee71534eb2a58b8708e08b84/sim/trip_planner.py#L231-L265) 和[图书馆决策](https://github.com/dinakh2/campus-sim/blob/fd867d3163850d57ee71534eb2a58b8708e08b84/sim/trip_planner.py#L333-L366) 会扣除往返耗时。石大版可让短课间的学生留在教学楼附近，长空课才去东馆。多人走同一路时共享只读路段，各自保存进度。
7. **[Yuka](https://github.com/Mugen87/yuka)** 将[追踪下一个路点和终点减速](https://github.com/Mugen87/yuka/blob/master/src/steering/behaviors/FollowPathBehavior.js#L51-L75)、[预测偏离道路后回正](https://github.com/Mugen87/yuka/blob/master/src/steering/behaviors/OnPathBehavior.js#L63-L121)、[邻近角色分离](https://github.com/Mugen87/yuka/blob/master/src/steering/behaviors/SeparationBehavior.js#L30-L53) 分成三个行为。石大版可先沿原计划位置计算有限的侧向偏移，门前使用排队位置。偏移要验证道路和墙体，且聊天判定和屏幕角色使用同一个最终位置。
8. **[AI Town](https://github.com/a16z-infra/ai-town)** 的[寻路处理](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/player.ts#L84-L155) 限制每个模拟步重算路径的次数，堵住后错开重试。[交谈处理](https://github.com/a16z-infra/ai-town/blob/main/convex/aiTown/conversation.ts#L45-L125) 会在靠近后暂停移动并安排双方相向。石大版按 E 锁定稳定的同学编号，沿用本地话题和关系值。退出时根据当前课表继续行程，无需引入云端模型。
9. **[traffic-simulation-de](https://github.com/movsim/traffic-simulation-de)** 的 [IDM 跟车模型](https://github.com/movsim/traffic-simulation-de/blob/master/js/models.js#L140-L180) 根据车距、相对速度和期望速度决定加减速。首版先按道路弧长与切线更新车身位置、朝向。再试同向前车减速和路口让行，避免原有路段循环在镜头内突然回到起点。
10. **[recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js)** 的[人群更新](https://github.com/isaac-mason/recast-navigation-js/blob/main/packages/recast-navigation-core/src/crowd.ts#L458-L535) 支持固定步长、补帧上限和显示插值。若南教楼或餐厅门口的局部避让仍失效，再抽取这片可行走区域试用。启用时由人群系统控制该段实际位置，日程只提供目标，避免两个系统每帧争写坐标。

### 大场景和动画

11. **[Three.js](https://github.com/mrdoob/three.js)** 的[多人动画示例](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_animation_multiple.html#L149-L216) 对比独立骨骼与共享骨骼。[距离分级](https://github.com/mrdoob/three.js/blob/dev/src/objects/LOD.js#L234-L280) 为往返切换保留阈值差，减少边界闪烁。近处同学独立播放动作，远处按动作和步伐分组。共享骨骼能减少重复计算，绘制次数还要另测。NPC 身份、社交状态和跟随中的猫独立于显示精度。
12. **[glTF Transform](https://github.com/donmccurdy/glTF-Transform)** 支持[资源去重](https://github.com/donmccurdy/glTF-Transform/blob/main/packages/functions/src/dedup.ts)、[按兼容条件合并图元](https://github.com/donmccurdy/glTF-Transform/blob/main/packages/functions/src/join.ts#L146-L195)和[重复网格实例化](https://github.com/donmccurdy/glTF-Transform/blob/main/packages/functions/src/instance.ts)。可以在模型副本上试用 `keepMeshes`，对比节点名、地标映射、视觉和帧耗时，避免把全校合成一个难以分区剔除的大网格。

## 三、项目内的迁移顺序

| 顺序 | 对应文件 | 做法与验收 |
| --- | --- | --- |
| 1. 对准校园 | [campus-view.js](../campus-view.js)、[navigation.js](../navigation.js) | 集中处理平面坐标与模型 X/Z 的双向转换。模型以米为单位，东为 +X，北为 −Z，高度为 Y。先还原光华大道旋转和平移，再转换单位。用南门、南教楼、东馆三个非共线点做往返检查，确认小地图、模型和到达点一致。 |
| 2. 走完第一条路 | [game.js](../game.js)、[render.js](../render.js) | 只保留一个主循环。让手动操作和自动导航走同一套碰撞、贴地与朝向更新。保留二维全图和小地图。转动相机后 W 仍朝视野前方，导航结束按 E 能上高数课。 |
| 3. 区分查看与到达 | [game.js](../game.js)、[landmarks.js](../landmarks.js) | 将点击时的平面反算换成镜头射线。远处点选可预览建筑，近处入口才允许上课或触发到达。检查东馆与总馆不会互相误判。明信片在完成当前帧绘制后取图，继续复用原有文字排版。 |
| 4. 接回生活模拟 | [life.js](../life.js)、[student-ui.js](../student-ui.js)、[student.js](../student.js) | 原学期时钟驱动所有活动。正常行走更新位置，上课跳时、切日或读档直接恢复目标时刻。核对迟到、体力消耗、课程掌握度、期末考卷草稿和结算各发生一次。 |
| 5. 接回同学和猫 | [social.js](../social.js)、[activities.js](../activities.js) | 按同学编号关联 3D 模型。猫继续读取实际走过的轨迹点，独立采样高度。测试贴墙转弯、传送、进出地图和恢复存档。 |
| 6. 发布前回归 | [index.html](../index.html)、[README.md](../README.md) | 缺模型、解码失败、浏览器无法创建 3D 场景时都要有明确提示和 2D 入口。若启动方式从本地文件变为网页地址，先验证旧存档能否访问，必要时提供导出、导入。 |

## 四、引用边界

这次仅学习实现思路。三个校园项目的根目录未发现明确的独立 LICENSE 文件，相关模型、照片和代码均未引入。Sketchbook、three-mesh-bvh、camera-controls、Yuka、AI Town、Three.js 和 glTF Transform 的仓库提供 MIT 许可。交通模拟仓库标注 [GPL-3.0](https://github.com/movsim/traffic-simulation-de)，仅参考跟车思路。Recast 的 [JS 封装](https://github.com/isaac-mason/recast-navigation-js/blob/main/LICENSE) 与[底层库](https://github.com/recastnavigation/recastnavigation/blob/main/License.txt) 分别列明许可。计划引入具体依赖时按所选版本核对许可和署名，代码许可与示例美术素材的许可分别检查。
