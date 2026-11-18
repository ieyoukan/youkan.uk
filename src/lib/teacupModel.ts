import {
	CircleGeometry,
	CubicBezierCurve3,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhongMaterial,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector2,
	Vector3,
} from "three";
import { TEACUP_COLORS } from "../consts/theme";

/** 外部モデル・テクスチャを使わない、小さな陶器のカップ。向きや照明は描画側で決める。 */
export function createTeacupModel() {
	const cup = new Group();
	cup.name = "teacup";
	// 広くぼける反射を抑え、釉薬をかけた陶器のような硬いハイライトにする。
	const porcelain = new MeshPhongMaterial({
		color: TEACUP_COLORS.porcelain, specular: TEACUP_COLORS.light, shininess: 220,
	});
	const trim = new MeshPhongMaterial({
		color: TEACUP_COLORS.rim, specular: TEACUP_COLORS.light, shininess: 180,
	});
	const tea = new MeshPhongMaterial({ color: TEACUP_COLORS.tea, shininess: 130, specular: TEACUP_COLORS.highlight });
	// 外側→丸い口縁→内側→底まで回すので、中が空洞のカップになる。
	const profile = [
		[0, 0], [0.34, 0], [0.40, 0.045], [0.40, 0.10], [0.36, 0.15],
		[0.44, 0.22], [0.58, 0.30], [0.72, 0.45], [0.84, 0.65],
		[0.93, 0.88], [0.97, 1.06], [0.97, 1.10], [0.94, 1.12],
		[0.90, 1.10], [0.89, 1.05], [0.85, 0.88], [0.76, 0.66],
		[0.64, 0.47], [0.50, 0.34], [0.34, 0.28], [0, 0.28],
	].map(([radius, height]) => new Vector2(radius, height));
	const body = new Mesh(new LatheGeometry(profile, 48), porcelain);
	body.name = "porcelain-bowl";
	cup.add(body);

	const ring = (radius: number, thickness: number, height: number) => {
		const mesh = new Mesh(new TorusGeometry(radius, thickness, 8, 48), trim);
		mesh.rotation.x = Math.PI / 2;
		mesh.position.y = height;
		cup.add(mesh);
	};
	ring(0.938, 0.026, 1.112);
	ring(0.392, 0.016, 0.07);

	const handleCurve = new CubicBezierCurve3(
		new Vector3(0.93, 0.92, 0), new Vector3(1.83, 1.14, 0),
		new Vector3(1.80, 0.10, 0), new Vector3(0.65, 0.36, 0),
	);
	const handle = new Mesh(new TubeGeometry(handleCurve, 32, 0.085, 8, false), porcelain);
	handle.name = "handle";
	cup.add(handle);

	const surface = new Mesh(new CircleGeometry(0.83, 48), tea);
	surface.name = "black-tea";
	surface.rotation.x = -Math.PI / 2;
	surface.position.y = 0.88;
	cup.add(surface);
	const reflection = new Mesh(
		new SphereGeometry(1, 16, 8),
		new MeshPhongMaterial({ color: TEACUP_COLORS.highlight, transparent: true, opacity: 0.5 }),
	);
	reflection.scale.set(0.30, 0.006, 0.07);
	reflection.position.set(-0.23, 0.89, -0.30);
	reflection.rotation.y = -0.35;
	cup.add(reflection);
	return cup;
}
