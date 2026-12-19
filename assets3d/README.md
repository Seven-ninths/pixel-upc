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
