import { describe, it, expect } from 'vitest'
import { decodeLyricText, parseLRC } from '../lrc.cjs'

describe('decodeLyricText', () => {
    it('decodes a legacy GBK sidecar without changing its timestamps', () => {
        const bytes = Buffer.concat([Buffer.from('[00:01.25]'), Buffer.from([0xce, 0xd2, 0xb0, 0xae, 0xd2, 0xf4, 0xc0, 0xd6])])
        expect(parseLRC(decodeLyricText(bytes))).toEqual([{ time: 1.25, text: '我爱音乐' }])
    })

    it('preserves UTF-8 and handles BOM-marked UTF-16 in either byte order', () => {
        const utf8 = Buffer.from('\ufeff[00:00]夜空')
        const utf16 = Buffer.from('\ufeff[00:00]夜空', 'utf16le')
        for (const bytes of [utf8, utf16, Buffer.from(utf16).swap16()]) {
            expect(decodeLyricText(bytes)).toBe('[00:00]夜空')
        }
    })
})

describe('parseLRC — 基本解析', () => {
    it('单小数位也是有效的时间戳', () => {
        expect(parseLRC('[00:01.5]hello\n[00:03]world')).toEqual([
            { time: 1.5, text: 'hello' },
            { time: 3, text: 'world' },
        ])
    })

    it('两位小数版基本解析：两条均匹配，按 time 升序', () => {
        expect(parseLRC('[00:01.50]hello\n[00:03]world')).toEqual([
            { time: 1.5, text: 'hello' },
            { time: 3, text: 'world' },
        ])
    })
})

describe('parseLRC — 毫秒段位数', () => {
    it('2 位毫秒按 /100：[00:01.50]a → time 1.5', () => {
        expect(parseLRC('[00:01.50]a')).toEqual([{ time: 1.5, text: 'a' }])
    })
    it('3 位毫秒按 /1000：[00:01.500]a → time 1.5', () => {
        expect(parseLRC('[00:01.500]a')).toEqual([{ time: 1.5, text: 'a' }])
    })
    it('冒号分隔毫秒按 3 位处理：[00:01:500]a → time 1.5', () => {
        expect(parseLRC('[00:01:500]a')).toEqual([{ time: 1.5, text: 'a' }])
    })
})

describe('parseLRC — offset 标签', () => {
    it('文件末尾声明的偏移也作用于此前所有歌词', () => {
        expect(parseLRC('[00:01]a\n[00:03]b\n[offset:+500]')).toEqual([
            { time: 1.5, text: 'a' },
            { time: 3.5, text: 'b' },
        ])
    })
    it('正 offset：[offset:+500] → time +0.5', () => {
        expect(parseLRC('[offset:+500]\n[00:01]a')).toEqual([{ time: 1.5, text: 'a' }])
    })
    it('负 offset：[offset:-1000] → time -1', () => {
        expect(parseLRC('[offset:-1000]\n[00:03]a')).toEqual([{ time: 2, text: 'a' }])
    })
    it('负结果钳制为 0：[offset:-2000] + [00:01] → time 0', () => {
        expect(parseLRC('[offset:-2000]\n[00:01]a')).toEqual([{ time: 0, text: 'a' }])
    })
})

describe('parseLRC — 行过滤', () => {
    it('元数据行（ti/ar/al/by）跳过，仅保留歌词行', () => {
        expect(parseLRC('[ti:title]\n[ar:artist]\n[al:album]\n[by: someone]\n[00:01]a')).toEqual([
            { time: 1, text: 'a' },
        ])
    })
    it('时间戳后无文本的行丢弃：[00:01] → []', () => {
        expect(parseLRC('[00:01]')).toEqual([])
    })
    it('纯空行/空白行丢弃 → []', () => {
        expect(parseLRC('\n   \n\t\n')).toEqual([])
    })
    it('未匹配行忽略：纯文本行 → []', () => {
        expect(parseLRC('plain text line')).toEqual([])
    })
    it('多时间戳行在每个时间点显示同一行歌词', () => {
        expect(parseLRC('[00:01][00:05]duet')).toEqual([
            { time: 1, text: 'duet' },
            { time: 5, text: 'duet' },
        ])
    })
})

describe('parseLRC — 排序与边界', () => {
    it('乱序输入按 time 升序输出', () => {
        expect(parseLRC('[00:30]late\n[00:05]early\n[01:10]last')).toEqual([
            { time: 5, text: 'early' },
            { time: 30, text: 'late' },
            { time: 70, text: 'last' },
        ])
    })
    it('空字符串输入 → []', () => {
        expect(parseLRC('')).toEqual([])
    })
    it('\\r\\n 行尾与 \\n 等价', () => {
        expect(parseLRC('[00:01.50]hello\r\n[00:03]world')).toEqual(
            parseLRC('[00:01.50]hello\n[00:03]world'),
        )
    })
})
