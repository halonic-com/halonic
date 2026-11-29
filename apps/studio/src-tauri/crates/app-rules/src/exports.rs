//! The functions the WebAssembly build exports (HAL-21575). This is the only
//! module with unsafe code: the `no_mangle` exports, as in
//! `halonic-e2e-noise-wasm` (design note HAL-21552). It imports nothing.
//!
//! The host never passes a pointer. It writes a request (see `json_call`)
//! into the input buffer and calls `rules_call` with its length, which
//! answers the length of the answer, then reads that many bytes at
//! `rules_output`. The answer stays there until the next call. A request
//! longer than the input buffer answers a `bad_request` refusal, before
//! anything is read.

#![allow(unsafe_code)]

use std::cell::RefCell;

use crate::json_call;

/// The longest request: room for a trust record at its 1 MiB limit, written
/// out as JSON inside the request.
const INPUT_BYTES: usize = 4 * 1024 * 1024;

struct Instance {
    input: Box<[u8]>,
    output: Vec<u8>,
}

thread_local! {
    static INSTANCE: RefCell<Instance> = RefCell::new(Instance {
        input: vec![0; INPUT_BYTES].into_boxed_slice(),
        output: Vec::new(),
    });
}

/// Where the host writes a request.
#[unsafe(no_mangle)]
pub extern "C" fn rules_input() -> *mut u8 {
    INSTANCE.with_borrow_mut(|instance| instance.input.as_mut_ptr())
}

/// The size of the input buffer.
#[unsafe(no_mangle)]
pub extern "C" fn rules_input_bytes() -> u32 {
    INPUT_BYTES as u32
}

/// Answers the request in the first `length` input bytes, and returns the
/// answer's length in bytes.
#[unsafe(no_mangle)]
pub extern "C" fn rules_call(length: u32) -> u32 {
    INSTANCE.with_borrow_mut(|instance| {
        let request = usize::try_from(length)
            .ok()
            .and_then(|length| instance.input.get(..length));
        let answer = match request {
            Some(request) => json_call::answer_bytes(request),
            None => json_call::answer_too_long(INPUT_BYTES),
        };
        instance.output = answer.into_bytes();
        u32::try_from(instance.output.len()).unwrap_or(0)
    })
}

/// Where the host reads the last answer.
#[unsafe(no_mangle)]
pub extern "C" fn rules_output() -> *const u8 {
    INSTANCE.with_borrow(|instance| instance.output.as_ptr())
}
