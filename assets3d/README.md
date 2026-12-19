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
