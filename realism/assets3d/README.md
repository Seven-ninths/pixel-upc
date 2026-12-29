# 唐岛湾校区离线模型

`campus-data.js` 供游戏切换至 3D 场景时加载。脚本将完整的 GLB 以 Base64 放入 `window.PixelCampusGLB`，浏览器可从解压后的本地目录打开游戏。模型的几何、材质、贴图、节点名称、坐标及原始署名全部保留。使用现成文件游玩无需安装 Node.js。

## 重新打包

开发者将原始模型置于项目的 `outputs/唐岛湾校区.glb` 后，使用 Node.js 在项目根目录执行下列命令。

```powershell
node tools/pack-campus.cjs
```

脚本仅使用 Node.js 内置模块，覆盖生成的 `assets3d/campus-data.js` 后回读解码，逐字节核对模型。当前模型有 34,826,012 字节，SHA-256 为 `0f1d8ab8ecb92438ef59932439d158bb819515a2725fd5b9083a4a19553019ca`。

## 离线渲染引擎

`engine.js` 内嵌 Three.js 0.170.0 和 GLTFLoader，许可见 [THREE-LICENSE.txt](THREE-LICENSE.txt)。需要重建引擎时，在独立开发目录中安装 `three@0.170.0` 与 `esbuild@0.25.12`，将以下内容保存为 `entry.js`。

```js
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
window.PixelEngine = { THREE, GLTFLoader };
```

运行 `npx esbuild entry.js --bundle --minify --target=es2020 --format=iife --legal-comments=inline --outfile=engine.js`。将输出文件和 Three.js 的许可证放回本目录。游戏运行时从本地加载引擎。

## 天空与景观纹理

`landscape-data.js` 以 WebP 数据保存唐岛湾校区航拍项目的运行时纹理。日间和黄昏天空取自该项目使用的 `kloofendal_48d_partly_cloudy_puresky` 和 `kloppenheim_06_puresky`，路面、草地和墙面使用 `asphalt_02`、`aerial_grass_rock` 和 `concrete_wall_007` 的细节通道。以上源素材来自 Poly Haven。树冠图集来自原项目的程序化树叶数据，四个通道分别保存受光、枝叶分区、深度与透明度。

这些纹理由 `landscape3d.js` 在浏览器中加载。目录版请保留全部脚本，单文件版和网页构建均已包含材质。游戏独立绘制实时场景，无需视频文件。

## 模型来源

原始 GLB 由用户提供。模型元数据注明，建筑轮廓和地形参考 [OpenStreetMap 贡献者提供的校园数据](https://www.openstreetmap.org/way/222840628)，适用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。全景影像来自中国石油大学（华东）与 720 云的[全景石大](https://www.720yun.com/vr/f83jzgyOea6)，另附[学校体育场馆资料](https://sports.upc.edu.cn/7677/list.htm)。未实测的建筑细节、遮挡面、树木和器械位置为近似复原。

模型的 WGS84 原点经纬度为 120.1708、35.94275。每单位为 1 米，X 正方向朝东，Y 正方向朝上，Z 负方向朝北。

离线包包含原始模型及其影像。对外发布前应核对相应素材的使用与分发权限。

## 人物、建筑与琴岛之眼

学生、衣饰和动作由 `actors3d.js` 生成。`architecture3d.js` 读取原模型的墙面范围、纹理坐标和层数，生成窗格、挑檐和屋顶设备。室内窗景、广场旗杆和风动效果参考唐岛湾校园航拍项目作近似还原。

[琴岛之眼](https://www.openstreetmap.org/node/8629536331) 使用 WGS84 经度 120.1692199、纬度 35.9336639。以校园模型原点换算成米后再旋转到小地图，避免南门朝向造成偏差。岸线与相邻商场参考 [海岸线](https://www.openstreetmap.org/way/15240751)、[商场建筑轮廓](https://www.openstreetmap.org/way/881584145) 和 [滑冰场轮廓](https://www.openstreetmap.org/way/881584143)。地图数据 © OpenStreetMap 贡献者，适用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。

轮盘尺寸与运行参数参考 [青岛新闻网](https://www.qingdaonews.com/content/2013-12/03/content_10152967.htm) 及 [携程景点介绍](https://you.ctrip.com/sight/qingdao5/1709148.html)，总高约 68 米、36 个座舱，运行一周约 13 分 14 秒。朝向、灯带及周边建筑高度为估算。

## 主楼与光华大道

`avenue3d.js` 以南门校名石为基准，沿校园地图坐标布置主楼上部、旗前广场周边、沿街绿化和学生公寓步道。主楼挑檐、顶部开口、竖向石材窗带、校名及四个取景角度参考唐岛湾校区视频，尺寸和位置为近似值。建筑底部继续使用原模型。道路寻路和碰撞使用原来的地图与网格，新增的长椅、灯杆和绿化仅作为景观。

步道上的行人采用已有的关节动画。他们随游戏时段出现，在人行道和宿舍步道上往返，不占用学生档案，也不参与对话。窗帘、灯光与桌椅轮廓由材质程序绘制。

## 近景人物与窗内光照

`portrait3d.js` 根据头部截面和五官位置生成近景面部、发型与肩带网格。袖口和裤管按人物关节位置更新，超出近景范围的行人使用简化模型。人物均为程序生成，未采集真人肖像。

`architecture3d.js` 的窗内光照移植自唐岛湾校区视频项目的 `world.frag`，根据观察方向计算室内墙面、窗帘、书桌、显示器等不同深度的遮挡。窗内空间只供观看。阳台、空调机位、窗台和楼梯间参考视频近似重建，保留原有的建筑轮廓、入口交互和地图导航。

## 地图校准与运动场

`assets3d/district.js` 收录校外 152 栋地上建筑、26 片用地、166 段道路及校内 27 个运动场地轮廓。数据取自 [OpenStreetMap](https://www.openstreetmap.org/#map=16/35.94275/120.1708)，范围为东经 120.154° 至 120.184°、北纬 35.933° 至 35.958°。保留原始 way 编号，坐标为以米为单位的连续 x、z 值，闭合轮廓省略重复的末点。数据 © OpenStreetMap 贡献者，按 [ODbL 1.0](https://www.openstreetmap.org/copyright) 提供。

`world3d.js` 使用模型中同一批屋顶顶点与地图经纬度标定比例。向东为 x 正向，向南为 z 正向。先计算 `x = (经度 - 120.1708) × 90228.8108`、`z = (35.94275 - 纬度) × 110957.9395`，再转换为小地图的投影和朝向。`grounds3d.js` 在建立碰撞网格前，按[逸夫楼钟塔轮廓](https://www.openstreetmap.org/way/935425216)调整墙角和钟面。可运行 `node --test tests/survey.cjs` 核对模型锚点、导航与场地数据。

校外有 41 栋建筑标注层数，其他楼高为估算。运动场分区参考地图、原有航拍底图和[学校体育部场馆信息](https://sports.upc.edu.cn/7677/list.htm)。西区球场内部划分、未标注球场的用途及器材尺寸为近似值。`terraces3d.js` 依据[学校对图书馆东馆的介绍](https://news.upc.edu.cn/info/1445/121935.htm)，沿原模型三层屋面和贴图布置露台绿篱和采光天窗。模型与地图部分同源，轮廓重合程度不能验证实地尺寸和楼高。

## 建筑高度与航拍参照

`elevations3d.js` 在建立碰撞、阴影和地面索引之前调整顶点，保留平面坐标。只有部件名称、旧模型的最高点都匹配时才执行。场馆保留入口和台阶标高，东馆保留西侧步行桥。用 `node --test tests/survey.cjs` 可以检查屋面最高点、透光孔、机位和导航。以下高度采用模型外轮廓的上沿，不能替代建筑测绘。

| 建筑 | 旧模型上沿 | 调整后的模型上沿 | 依据 |
| --- | ---: | ---: | --- |
| 体育馆比赛馆 | 31.00 m | 31.40 m | [竣工报道](https://qingdaonews.com/content/2009-08/14/content_8118211.htm)给出带小数的数值，[学校体育部](https://sports.upc.edu.cn/7677/list.htm)介绍为 31 m |
| 体育馆训练馆 | 16.47 m | 23.80 m | 同一竣工报道及学校场馆楼层表。三层之间的分隔标高为估算 |
| 图书馆东馆 | 29.48 m | 25.53 m | [项目介绍](https://bp.bjkcsj.com/html/2023-03/1317.html)列出建筑高度 22.43 m。取靠山一侧玻璃底部 3.10 m 为近似起算面，叠加建筑高度。坡地室外设计标高未核实 |
| 讲堂群 | 13.47 m | 15.30 m | [青岛校区一期设计说明](https://www.dcbbs.com/p-215919.html)中弧形讲堂群的方案值 |
| 南堂 | 20.42 m | 25.20 m | 同一方案中讲堂群南侧综合教学楼的高度，按位置和五层轮廓匹配。此处指讲堂群南侧的楼，南教楼未改动 |

[校庆视频约 00:05 和 00:12 至 00:13](https://www.youtube.com/watch?v=KertxXrShz4&t=12s)可见南门双翼、光华大道中轴、文理楼窗带和主楼轮廓。[宣传片片头](https://www.youtube.com/watch?v=0ZPI_VZLd7g)用于比对入口的钢架、玻璃和挑檐。视频只供目视参考，没有将画面或音频嵌入游戏。

主楼沿用已有楼层和约 74 m 的屋盖高度。[校方资料](https://news.upc.edu.cn/xwwcs/yxdt/127.htm)提到图文信息中心 17 层，与早期方案的 15 层不符，未按方案压低塔楼。两个直径约 23 m 的孔口由原模型 `central-canopy` 的边界恢复。顶层机房按画面比例估算，最高约 83.7 m。主楼、南门和两侧窗带尚无实测尺寸。

## 教学楼与学生公寓

建筑位置以现有 GLB 和 [OpenStreetMap 校园轮廓](https://www.openstreetmap.org/way/222840628) 为准。楼层、高度与构造优先使用中国石油大学（华东）党委宣传部的建筑介绍和[校方建设报道](https://news.upc.edu.cn/info/1432/73044.htm)。[学校公寓照片](https://xcb.upc.edu.cn/2022/0712/c19876a380199/page.htm)、[迎新资料中的外景和楼号图](https://www.sohu.com/a/166031753_349496)与[校庆航拍约 00:14](https://www.youtube.com/watch?v=KertxXrShz4&t=14s)用于识别窗排、走廊和颜色。外部视频和照片仅供目视参考。

下表列出游戏里相对地面的主体高度。除单独注明的校方数据外，米数是模型参数，便于核验窗格、屋面和相机碰撞。未计入屋顶设备、格栅及楼梯间。游戏只表现地上外观，地下层和室内平面未逐层还原。

| 建筑 | 游戏层数与主体高度（米） | 校方资料与建模估算 |
| --- | --- | --- |
| [工科实验楼 A 至 D 座](https://xcb.upc.edu.cn/2022/0712/c19876a380214/page.htm) | 均为 7 层，28.92 | 校方说明四栋 U 形楼之间有多层悬空走廊，A 座与逸夫楼有二层观海平台。沿用[地图中的楼群](https://www.openstreetmap.org/way/924350849)与 B 座原有层高，根据滨海大道方向的校方照片推定三段连廊、顶层桁架和楼梯窗的位置与尺寸 |
| [工科实验楼 E 座](https://xcb.upc.edu.cn/2022/0712/c19876a380213/page.htm) | 21 层，81.90 | 校方明确 21 层和内庭院布局。按[原楼体](https://www.openstreetmap.org/way/924350773)屋顶图像推算东侧塔楼约 70 × 24 米，内庭位于其北侧并向西拓宽。裙房暂设 3 层，上部 18 层按每层 3.8 米估算，格栅另高约 1.7 米 |
| [留学生及培训生综合楼](https://xcb.upc.edu.cn/2022/0712/c19876a380209/page.htm) | 15 层，52.75 | 主楼层数和高度来自学校。现有[地图](https://www.openstreetmap.org/way/924350774)没有提供分翼高度，各翼暂按同一标高处理 |
| [综合实验楼](https://xcb.upc.edu.cn/2022/0712/c19876a380208/page.htm)（游戏中称特种实验楼） | 4 和 5 层，17.82 和 21.62 | 校方说明 5 层、局部 4 层。按模型高低关系分配到[西块](https://www.openstreetmap.org/way/924350834)和[东块](https://www.openstreetmap.org/way/924350835)，分界与采光带位置为推定 |
| [南教楼](https://xcb.upc.edu.cn/2022/0712/c19876a380210/page.htm)、[文理楼](https://xcb.upc.edu.cn/2022/0712/c19876a380212/page.htm) | 都是 5 层，分别为 24.42 和 21.50 | 学校给出两栋楼的层数和文理楼高度。南教楼米数沿用原模型 |
| [基础实验楼](https://xcb.upc.edu.cn/2022/0712/c19876a380215/page.htm) | 地上 6 层，27.90 | 学校明确首层 6 米、其余每层 4.2 米。将这一剖面用于 [D 区](https://www.openstreetmap.org/way/924350836)和[北侧楼体](https://www.openstreetmap.org/way/924350837)，另加原底座 0.48 米和女儿墙 0.42 米。楼栋分区和外廊深度仍需竣工图确认 |
| 1 至 9 号学生公寓 | 6 层，19.32 | [入住资料](https://youqichuyun.com/forum.php?mobile=2&mod=viewthread&tid=18337)提到 4 至 7 号为六层，其余沿用模型。1 至 3 号沿街一侧按照片布置白色挑板、砖色隔板与两段低连廊。4 至 9 号为成组窗 |
| [10 号](https://www.openstreetmap.org/way/924350815)至[17 号](https://www.openstreetmap.org/way/924350821)学生公寓 | 7 层，22.42 | 参照入住资料和外景照布置浅色基座、四层砖红阳台、顶层和山墙楼牌。四座连廊从相邻楼梯间接出，端点和楼层推定，未开放桥上行走 |
| [18 号](https://www.openstreetmap.org/way/932310170)和[19 号](https://www.openstreetmap.org/way/856247223)学生公寓 | 8 层，25.52 | 迎新资料说明为 8 层，沿用相接的 U 形轮廓。普通公寓首层按 3.40 米，其上每层按 3.10 米，另加 0.42 米女儿墙 |
| 研究生公寓 | 1、2 号各 7 层，23.14。3 号 9 层，29.58 | 根据学校外景照中的蓝色楼牌、底层和窗排推定 2 号、[3 号](https://www.openstreetmap.org/way/924350843)层数。1 号参考 2 号。上部每层沿用 3.22 米。3 号使用局部深灰框架和白色外沿，未获得竣工测量数据 |

高度与实体连廊在建立碰撞和阴影索引前校准。运行 `node --test tests/survey.cjs` 可核验地图顶点、窗排、内庭院开口、连廊净空和取景视线。在室外按 G 向前切换视频机位，Shift + G 向后切换。第 13 至 23 个机位可查看这组建筑，按 B 回到地面。

## 玉兰苑与生活区店铺

按 M 打开「校园店铺与服务」可选择玉兰苑附近的肯德基、四个公寓超市和两处校园服务点。按 E 查看校方资料与地图点位。校方资料用于确认设施与所在片区，地图用于定位。入口、外观和橱窗是美术近似，消费项目和价格只用于游戏。

- [学校就餐说明](https://cie.upc.edu.cn/admission_cn/xysh1/xyss.htm)确认校内有肯德基。[高德店铺页](https://www.amap.com/place/B0FFJFZ646)和[地图点位](https://www.openstreetmap.org/node/8579025243)用于定位。游戏将入口投影到玉兰苑靠荟萃路的立面，不认定实际店铺的楼层和门宽。
- [学校后勤服务指南](https://hqc.upc.edu.cn/2026/0904/c22148a499027/page.htm)列出的生活区超市位于 11、15、17 号和研 2 公寓。只展示超市类别，未确认现运营商。© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)提供的点位采用 ODbL 许可，节点编号见 `campus-view.js` 中的 `outlets`。导航落点向路边偏移 2.65 米，便于游戏中通行。
- [校方服务指南](https://hqc.upc.edu.cn/2026/0626/c22148a496051/page.htm)标注了 [13 号公寓](https://www.openstreetmap.org/way/924350817)东侧的中国邮政营业厅和 [18 号公寓](https://www.openstreetmap.org/way/932310170)北侧的后勤服务大厅。标记取相应外墙中段，停步位置与墙相距 4.65 米，门面为示意，不代表营业状态。
- 不采用单一旧地图记录推断饮品店和便利店的营业状态。[快递网点招租公告](https://gzc.upc.edu.cn/2026/0204/c22664a483601/page.htm)提到新旧址过渡，[离校服务指南](https://hqc.upc.edu.cn/2026/0626/c22148a496051/page.htm)列的是毕业季服务地点，尚不足以确认常设门店的精确入口，因此不在游戏中标记。

## 逸夫楼与南门中轴

[校方的逸夫实验楼介绍](https://xcb.upc.edu.cn/2022/0712/c19876a380203/page.htm)给出了 40.3 米钟塔、局部五层、架空段、室外大台阶及会议中心的外形。依照[地图轮廓](https://www.openstreetmap.org/way/924350814)和原有航拍屋面图，游戏分开处理实验楼、采光庭院和低层会议中心。19 米与 9.5 米的屋面、31 级台阶和斜玻璃顶的坡度均为估算。台阶与地面使用同一套碰撞检测。

[校园平面图](https://upce.upc.edu.cn/2018/0404/c8300a143081/pagem.htm)和[校方发布的中轴航拍画面](https://news.upc.edu.cn/info/1432/99947.htm)用于核对创造太阳、绿地和道路的相对位置。南教楼和文理楼的竖向楼名、窗框与外廊参考上表所列的校方照片。第 24 至 27 个视频机位依次查看玉兰苑沿街、逸夫会议中心、文理楼与南门中轴。

## 教学楼和公寓周边

地图数据来自 OpenStreetMap 贡献者，适用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。`avenue3d.js` 对照 34 处绿地的图形范围布置近景，保留穿过绿地的步道。1 至 3 号公寓附近的[行道树](https://www.openstreetmap.org/way/981314177)采用地图上的排列方向。[校方公寓介绍](https://xcb.upc.edu.cn/2022/0712/c19876a380199/page.htm)提供公寓分组和布局参考。树木的具体间隔、种类、树池与铺装均为近似表现。

四处自行车停放点分别对应 2021 年 9 月的地图记录 [9122015335](https://www.openstreetmap.org/node/9122015335)、[9122015336](https://www.openstreetmap.org/node/9122015336)、[9122015337](https://www.openstreetmap.org/node/9122015337) 和 [9122015338](https://www.openstreetmap.org/node/9122015338)。蓝点表示原始位置，方框表示可到达的步行落点。车数、朝向、颜色和车位空缺是场景模拟。19 号公寓旁车列为避让绿化边缘向南调整约 1.2 米。另一条记录 [9122015334](https://www.openstreetmap.org/node/9122015334) 与模型中的 18 号公寓轮廓重叠，暂未布置。地图记录不保证当前仍有车辆或设施。

[学校体育部场馆介绍](https://sports.upc.edu.cn/7677/list.htm)列出研究生公寓南侧的球场数和场地材质。[地块 924350847](https://www.openstreetmap.org/way/924350847) 只标明运动场边界，游戏沿用该边界表现塑胶地面。具体项目、器械排布及场线仍待核实。

## 树木、草坪与季节

校方于 2023 年发布的[唐岛湾校区工程建设进展](https://jjc.upc.edu.cn/2023/0423/c7314a401694/page.htm)记录了中心绿地的银杏、五角枫、常绿乔木和樱花路复建工作。春季花簇、秋季叶色、飘落的花瓣和树叶据此作季节模拟。楼旁草叶沿地图绿地分布，避开道路和墙体。树种、单棵树的位置、树池和柱脚细节为近似表现，未逐株或逐柱实测。


## 荟萃路与华东路交叉口

[荟萃苑](https://www.openstreetmap.org/way/924350765)、[9 号公寓](https://www.openstreetmap.org/way/924350831)和 [18 号公寓](https://www.openstreetmap.org/way/932310170)以模型和地图轮廓为准。南阶、白色廊架、路牌、斑马线、树池、冬季树干涂白、盲道、阳台外挑和晾衣参考项目提供的街景照片。台阶数量、栏杆高度和细部位置为估计。中国银行的指示牌根据照片和[校方网点资料](https://gzc.upc.edu.cn/2025/1210/c22664a479551/page.htm)还原，不标记实际入口。没有使用街景原图或照片中的车牌。从地面按住 Shift 反向切换 G，第 3 至 11 次为街景。

### 风华路和 18 号公寓

用户提供的夜景和地图圈注用于定位 [3 号公寓](https://www.openstreetmap.org/way/924350829)东侧的警务室和相邻的留学服务中心。位置落在风华路一侧。后勤服务大厅按[学校后勤指南](https://hqc.upc.edu.cn/2026/0626/c22148a496051/page.htm)放在 18 号公寓北侧。门面宽度、相邻间隔、柱距、灯具位置和色温根据照片估算。窗内亮灯分布是视觉模拟。未标注未能确认位置的创客空间。

18 号公寓的 [楼下步道](https://www.openstreetmap.org/way/924350863)穿过靠 19 号公寓的一端。沿地图步道与墙面的交点开口，保留上层，按实拍放置四根短柱。通行宽度和净高为估计，实景中不能据此判断净空。楼顶轮廓仍用于地图，地面碰撞按通道分开。冬季日照取校区纬度和近冬至的近似太阳赤纬，游戏时间以正午为太阳过中天时刻。

[逸夫楼前东侧](https://www.openstreetmap.org/way/935425213)与[西侧](https://www.openstreetmap.org/way/935425214)、[工科楼与西区球场之间](https://www.openstreetmap.org/way/982163075)、[西区公寓旁](https://www.openstreetmap.org/way/930702747)、[唐岛湾餐厅南侧](https://www.openstreetmap.org/way/924350924)使用地图停车区域边界。工科楼旁按记录的 20 个车位绘制，其他标线、停放车辆、车流和人流为模拟。[西区运动场](https://www.openstreetmap.org/way/924350848)内沿用模型原有球场排布，篮架尺寸和位置未实测。

### 图书馆与南堂步道

主楼前树池跟随原有行道树位置，保留横向通道和旗台。图书馆往南堂段沿基础实验楼群 D 区南侧道路，向东衔接原有步道。灰色花岗岩、深色分带、球灯挂旗、白色窗框、绿色百叶、拼石矮墙和木座参考冬季实拍制作。墙座位置、铺装尺寸和树距为估计，未加入照片原图或新的实测地图点。
