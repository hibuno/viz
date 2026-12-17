use std::{cell::RefCell, rc::Rc};
use wasm_bindgen::{prelude::*, JsCast};
use web_sys::*;
type Gl = WebGl2RenderingContext;

const BINS: usize = 64;
const LAYERS: usize = 7;
const POINTS: usize = 256;

mod motion;
const VERT: &str = include_str!("shaders/shader.vert");

fn compile(gl: &Gl, kind: u32, src: &str) -> Result<WebGlShader, JsValue> {
    let s = gl.create_shader(kind).ok_or("no shader")?;
    gl.shader_source(&s, src);
    gl.compile_shader(&s);
    if gl.get_shader_parameter(&s, Gl::COMPILE_STATUS).is_truthy() {
        Ok(s)
    } else {
        Err(gl.get_shader_info_log(&s).unwrap_or_default().into())
    }
}

fn texture(gl: &Gl, unit: u32) -> Option<WebGlTexture> {
    let t = gl.create_texture();
    gl.active_texture(Gl::TEXTURE0 + unit);
    gl.bind_texture(Gl::TEXTURE_2D, t.as_ref());
    for (k, v) in [
        (Gl::TEXTURE_MIN_FILTER, Gl::LINEAR),
        (Gl::TEXTURE_MAG_FILTER, Gl::LINEAR),
        (Gl::TEXTURE_WRAP_S, Gl::CLAMP_TO_EDGE),
        (Gl::TEXTURE_WRAP_T, Gl::CLAMP_TO_EDGE),
    ] {
        gl.tex_parameteri(Gl::TEXTURE_2D, k, v as i32);
    }
    t
}

/// Loads an optional image; `flag` turns on only if the file exists.
fn image(
    gl: &Gl,
    prog: &WebGlProgram,
    unit: u32,
    id: &str,
    flag: &str,
) -> Result<HtmlImageElement, JsValue> {
    let img: HtmlImageElement = window()
        .unwrap()
        .document()
        .unwrap()
        .get_element_by_id(id)
        .ok_or("missing image")?
        .dyn_into()?;
    let tex = texture(gl, unit);
    let loc = gl.get_uniform_location(prog, flag);
    let aspect = gl.get_uniform_location(
        prog,
        if unit == 1 {
            "u_bg_aspect"
        } else {
            "u_logo_aspect"
        },
    );
    let (gl, i) = (gl.clone(), img.clone());
    let cb = Closure::<dyn FnMut()>::new(move || {
        gl.active_texture(Gl::TEXTURE0 + unit);
        gl.bind_texture(Gl::TEXTURE_2D, tex.as_ref());
        gl.pixel_storei(Gl::UNPACK_FLIP_Y_WEBGL, 1);
        let ok = gl.tex_image_2d_with_u32_and_u32_and_html_image_element(
            Gl::TEXTURE_2D,
            0,
            Gl::RGBA as i32,
            Gl::RGBA,
            Gl::UNSIGNED_BYTE,
            &i,
        );
        gl.pixel_storei(Gl::UNPACK_FLIP_Y_WEBGL, 0);
        if ok.is_ok() {
            gl.uniform1f(loc.as_ref(), 1.0);
            gl.uniform1f(
                aspect.as_ref(),
                i.natural_width() as f32 / i.natural_height() as f32,
            );
            gl.generate_mipmap(Gl::TEXTURE_2D);
            gl.tex_parameteri(
                Gl::TEXTURE_2D,
                Gl::TEXTURE_MIN_FILTER,
                Gl::LINEAR_MIPMAP_LINEAR as i32,
            );
        }
    });
    img.set_onload(Some(cb.as_ref().unchecked_ref()));
    cb.forget();

    Ok(img)
}

#[wasm_bindgen]
pub fn start(analyser: AnalyserNode, sample_rate: f32) -> Result<WebGlProgram, JsValue> {
    let win = window().ok_or("no window")?;
    let doc = win.document().ok_or("no document")?;
    let canvas: HtmlCanvasElement = doc.get_element_by_id("c").ok_or("no canvas")?.dyn_into()?;
    let gl: Gl = canvas
        .get_context("webgl2")?
        .ok_or("no webgl2")?
        .dyn_into()?;

    let prog = gl.create_program().ok_or("no program")?;
    gl.attach_shader(&prog, &compile(&gl, Gl::VERTEX_SHADER, VERT)?);
    gl.attach_shader(
        &prog,
        &compile(
            &gl,
            Gl::FRAGMENT_SHADER,
            include_str!("shaders/shader.frag"),
        )?,
    );
    gl.link_program(&prog);
    if !gl.get_program_parameter(&prog, Gl::LINK_STATUS).is_truthy() {
        return Err(gl.get_program_info_log(&prog).unwrap_or_default().into());
    }
    gl.use_program(Some(&prog));

    let u = |n: &str| gl.get_uniform_location(&prog, n);
    for (i, n) in ["u_spec", "u_bg", "u_logo", "u_text"].iter().enumerate() {
        gl.uniform1i(u(n).as_ref(), i as i32);
    }
    image(&gl, &prog, 1, "backdrop", "u_has_bg")?;
    image(&gl, &prog, 2, "art", "u_has_logo")?;
    let spec_tex = texture(&gl, 0);
    let peaks = u("u_peaks");
    let phase = u("u_phase");
    let dust = u("u_dust");
    let gust = u("u_gust");
    let dust_time = u("u_dust_time");
    let dust_distance = u("u_dust_distance");
    let wide = u("u_wide");
    let audio: HtmlAudioElement = doc
        .get_element_by_id("audio")
        .ok_or("no audio")?
        .dyn_into()?;
    analyser.set_fft_size(2048);
    analyser.set_smoothing_time_constant(0.55);
    analyser.set_max_decibels(-14.0);
    let hz = sample_rate / 2048.0;
    let positions: [f32; BINS] = std::array::from_fn(|i| {
        let t = i as f32 / (BINS - 1) as f32;
        (40.0 * 200f32.powf(t) / hz).min(1022.)
    });
    let (res, time, travel, bass_loc) = (u("u_res"), u("u_time"), u("u_travel"), u("u_bass"));
    let mut raw = vec![0u8; 1024];
    let mut spectrum = [0f32; BINS];
    let mut motion = motion::Motion::default();
    let pixels = js_sys::Float32Array::new_with_length(motion.pixels.len() as u32);
    let mut preview = 1.0;
    let mut last = 0.0f64;

    let frame: Rc<RefCell<Option<Closure<dyn FnMut(f64)>>>> = Rc::default();
    let next = frame.clone();
    *frame.borrow_mut() = Some(Closure::new(move |ms: f64| {
        let dt = ((ms - last) / 1000.0).min(0.05) as f32;
        last = ms;
        analyser.get_byte_frequency_data(&mut raw);

        // Interpolate log-spaced bands; the first 16 span 40–141 Hz.
        let mut now = positions.map(|pos| {
            let k = pos as usize;
            let v = raw[k] as f32;
            ((v + (raw[k + 1] as f32 - v) * pos.fract()) / 255.).powf(1.7)
        });
        let src = now;
        for i in 0..BINS {
            now[i] = (src[i.saturating_sub(1)] + 2.0 * src[i] + src[(i + 1).min(BINS - 1)]) / 4.0;
            let rate = if now[i] > spectrum[i] { 46. } else { 12. };
            spectrum[i] += (now[i] - spectrum[i]) * (1. - (-rate * dt).exp());
        }
        let paused = if audio.paused() { 1. } else { 0. };
        preview += (paused - preview) * (1. - (-9. * dt).exp());
        motion.update(&spectrum, preview, ms as f32 * 0.001, dt);
        pixels.copy_from(&motion.pixels);
        let bass = spectrum[..16].iter().sum::<f32>() / 16.0;
        let bass = bass.powi(2);

        let (w, h) = (canvas.width(), canvas.height());
        gl.viewport(0, 0, w as i32, h as i32);

        gl.active_texture(Gl::TEXTURE0);
        gl.bind_texture(Gl::TEXTURE_2D, spec_tex.as_ref());
        let _ = gl
            .tex_image_2d_with_i32_and_i32_and_i32_and_format_and_type_and_opt_array_buffer_view(
                Gl::TEXTURE_2D,
                0,
                Gl::RGBA16F as i32,
                POINTS as i32,
                LAYERS as i32,
                0,
                Gl::RGBA,
                Gl::FLOAT,
                Some(&pixels),
            );

        gl.uniform2f(res.as_ref(), w as f32, h as f32);
        gl.uniform1f(time.as_ref(), (ms / 1000.0) as f32);
        gl.uniform2f(travel.as_ref(), motion.travel[0], motion.travel[1]);
        gl.uniform1f(gust.as_ref(), motion.gust);
        gl.uniform1f(dust_time.as_ref(), motion.dust_time);
        gl.uniform1f(dust_distance.as_ref(), motion.distance);
        gl.uniform4fv_with_f32_array(peaks.as_ref(), &motion.peaks);
        gl.uniform1f(phase.as_ref(), motion.phase);
        gl.uniform1f(bass_loc.as_ref(), bass);
        gl.uniform1f(wide.as_ref(), spectrum.iter().sum::<f32>() / BINS as f32);
        gl.uniform1i(dust.as_ref(), 0);
        gl.draw_arrays(Gl::TRIANGLES, 0, 3);
        gl.uniform1i(dust.as_ref(), 1);
        gl.enable(Gl::BLEND);
        gl.blend_func_separate(
            Gl::SRC_ALPHA,
            Gl::ONE_MINUS_SRC_ALPHA,
            Gl::ONE,
            Gl::ONE_MINUS_SRC_ALPHA,
        );
        gl.draw_arrays(Gl::POINTS, 0, 1250);
        gl.disable(Gl::BLEND);

        if let (Some(w), Some(f)) = (window(), next.borrow().as_ref()) {
            let _ = w.request_animation_frame(f.as_ref().unchecked_ref());
        }
    }));
    win.request_animation_frame(
        frame
            .borrow()
            .as_ref()
            .ok_or("no frame")?
            .as_ref()
            .unchecked_ref(),
    )?;
    Ok(prog)
}
