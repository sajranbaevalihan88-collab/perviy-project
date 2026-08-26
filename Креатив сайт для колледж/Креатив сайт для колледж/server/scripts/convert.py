"""
CreativeEdu — конвертер файлов
Преобразует PPTX в PNG-слайды и DOCX в HTML

Usage:
  python convert.py pptx input.pptx output_dir
  python convert.py docx input.docx output_dir
"""
import sys
import os
import json

def convert_pptx(input_path, output_dir):
    """Конвертация слайдов PowerPoint в изображения PNG"""
    from pptx import Presentation
    from PIL import Image, ImageDraw, ImageFont
    from pptx.util import Inches, Pt, Emu
    from pptx.dml.color import RGBColor
    from pptx.enum.text import PP_ALIGN
    import io

    os.makedirs(output_dir, exist_ok=True)
    prs = Presentation(input_path)
    
    slide_width = prs.slide_width or Emu(9144000)  # по умолчанию 10 дюймов
    slide_height = prs.slide_height or Emu(6858000)  # по умолчанию 7,5 дюйма
    
    # Переводим EMU в пиксели (96 DPI)
    px_width = int(slide_width / 914400 * 96 * 2)  # двойной размер для качества
    px_height = int(slide_height / 914400 * 96 * 2)
    
    slides_info = []
    
    for i, slide in enumerate(prs.slides):
        img = Image.new('RGB', (px_width, px_height), (255, 255, 255))
        draw = ImageDraw.Draw(img)
        
        # Пробуем загрузить шрифт Arial
        try:
            font_large = ImageFont.truetype("arial.ttf", 48)
            font_medium = ImageFont.truetype("arial.ttf", 32)
            font_small = ImageFont.truetype("arial.ttf", 24)
        except:
            font_large = ImageFont.load_default()
            font_medium = font_large
            font_small = font_large
        
        for shape in slide.shapes:
            # Координаты и размеры фигуры
            left = int((shape.left or 0) / 914400 * 96 * 2) if shape.left else 0
            top = int((shape.top or 0) / 914400 * 96 * 2) if shape.top else 0
            width = int((shape.width or 0) / 914400 * 96 * 2) if shape.width else px_width
            height_s = int((shape.height or 0) / 914400 * 96 * 2) if shape.height else 100
            
            # Заливка фигуры, если она есть
            if hasattr(shape, 'fill') and shape.fill and shape.fill.type is not None:
                try:
                    fc = shape.fill.fore_color
                    if fc is not None and hasattr(fc, 'type') and fc.type is not None and hasattr(fc, 'rgb') and fc.rgb:
                        fill_color = (fc.rgb[0], fc.rgb[1], fc.rgb[2])
                        draw.rectangle([left, top, left + width, top + height_s], fill=fill_color)
                except:
                    pass
            
            # Отрисовка изображений
            if shape.shape_type == 13:  # картинка
                try:
                    image_stream = io.BytesIO(shape.image.blob)
                    pic = Image.open(image_stream)
                    pic = pic.resize((width, height_s), Image.LANCZOS)
                    img.paste(pic, (left, top))
                except:
                    draw.rectangle([left, top, left + width, top + height_s], outline=(150, 150, 150))
                    draw.text((left + 10, top + 10), "[Изображение]", fill=(150, 150, 150), font=font_small)
            
            # Отрисовка текста
            if shape.has_text_frame:
                y_offset = top + 10
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if not text:
                        y_offset += 20
                        continue
                    
                    # Определяем размер шрифта
                    font = font_medium
                    text_color = (0, 0, 0)
                    
                    for run in para.runs:
                        if run.font.size:
                            pt_size = run.font.size.pt
                            if pt_size >= 28:
                                font = font_large
                            elif pt_size >= 18:
                                font = font_medium
                            else:
                                font = font_small
                        if run.font.color and hasattr(run.font.color, 'rgb') and run.font.color.rgb:
                            rgb = run.font.color.rgb
                            text_color = (rgb[0], rgb[1], rgb[2])
                        break
                    
                    # Перенос слов по ширине
                    max_width = width - 20
                    words = text.split()
                    lines = []
                    current_line = ""
                    for word in words:
                        test = current_line + " " + word if current_line else word
                        bbox = draw.textbbox((0, 0), test, font=font)
                        if bbox[2] - bbox[0] <= max_width:
                            current_line = test
                        else:
                            if current_line:
                                lines.append(current_line)
                            current_line = word
                    if current_line:
                        lines.append(current_line)
                    
                    for line in lines:
                        if y_offset < top + height_s - 10:
                            draw.text((left + 10, y_offset), line, fill=text_color, font=font)
                            bbox = draw.textbbox((0, 0), line, font=font)
                            y_offset += (bbox[3] - bbox[1]) + 8
        
        # Сохраняем слайд
        slide_path = os.path.join(output_dir, f'slide_{i+1}.png')
        img.save(slide_path, 'PNG', quality=95)
        
        # Извлекаем заметки к слайду
        notes = ''
        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame.text
        
        slides_info.append({
            'index': i + 1,
            'filename': f'slide_{i+1}.png',
            'notes': notes,
            'texts': [shape.text for shape in slide.shapes if shape.has_text_frame]
        })
    
    return {
        'type': 'pptx',
        'total_slides': len(slides_info),
        'width': px_width // 2,
        'height': px_height // 2,
        'slides': slides_info
    }


def convert_docx(input_path, output_dir):
    """Конвертация документа Word в HTML"""
    import mammoth
    
    os.makedirs(output_dir, exist_ok=True)
    
    # Картинки из документа сохраняем в выходную папку
    image_counter = [0]
    
    def convert_image(image):
        image_counter[0] += 1
        ext = image.content_type.split('/')[-1] if image.content_type else 'png'
        if ext == 'jpeg': ext = 'jpg'
        filename = f'image_{image_counter[0]}.{ext}'
        filepath = os.path.join(output_dir, filename)
        with open(filepath, 'wb') as f:
            f.write(image.read())
        return {'src': f'/uploads/converted/{os.path.basename(output_dir)}/{filename}'}
    
    with open(input_path, 'rb') as f:
        result = mammoth.convert_to_html(f, convert_image=mammoth.images.img_element(convert_image))
    
    html = result.value
    messages = result.messages
    
    # Добавляем базовые стили для красивого отображения
    styled_html = f'''<div class="docx-content" style="
        font-family: 'Inter', -apple-system, sans-serif;
        line-height: 1.8;
        color: var(--text-primary, #e0e0e0);
        max-width: 100%;
        word-wrap: break-word;
    ">
        <style>
            .docx-content h1 {{ font-size: 2em; font-weight: 700; margin: 1em 0 0.5em; color: var(--text-primary, #fff); }}
            .docx-content h2 {{ font-size: 1.5em; font-weight: 600; margin: 0.8em 0 0.4em; color: var(--text-primary, #fff); }}
            .docx-content h3 {{ font-size: 1.25em; font-weight: 600; margin: 0.6em 0 0.3em; }}
            .docx-content p {{ margin: 0.5em 0; }}
            .docx-content table {{ border-collapse: collapse; width: 100%; margin: 1em 0; }}
            .docx-content th, .docx-content td {{ border: 1px solid var(--border-primary, #333); padding: 8px 12px; text-align: left; }}
            .docx-content th {{ background: var(--bg-glass, rgba(255,255,255,0.05)); font-weight: 600; }}
            .docx-content img {{ max-width: 100%; height: auto; border-radius: 8px; margin: 0.5em 0; }}
            .docx-content ul, .docx-content ol {{ padding-left: 2em; margin: 0.5em 0; }}
            .docx-content li {{ margin: 0.3em 0; }}
            .docx-content strong {{ font-weight: 700; }}
            .docx-content em {{ font-style: italic; }}
            .docx-content blockquote {{ border-left: 3px solid var(--primary-500, #6366f1); padding-left: 1em; margin: 1em 0; color: var(--text-secondary, #aaa); }}
        </style>
        {html}
    </div>'''
    
    # Сохраняем HTML
    html_path = os.path.join(output_dir, 'content.html')
    with open(html_path, 'w', encoding='utf-8') as f:
        f.write(styled_html)
    
    return {
        'type': 'docx',
        'html': styled_html,
        'warnings': [str(m) for m in messages],
        'images': image_counter[0]
    }


if __name__ == '__main__':
    if len(sys.argv) < 4:
        print(json.dumps({'error': 'Формат: convert.py <pptx|docx> <входной_файл> <выходная_папка>'}))
        sys.exit(1)
    
    file_type = sys.argv[1].lower()
    input_path = sys.argv[2]
    output_dir = sys.argv[3]
    
    if not os.path.exists(input_path):
        print(json.dumps({'error': f'Файл не найден: {input_path}'}))
        sys.exit(1)
    
    try:
        if file_type == 'pptx':
            result = convert_pptx(input_path, output_dir)
        elif file_type == 'docx':
            result = convert_docx(input_path, output_dir)
        else:
            result = {'error': f'Неподдерживаемый тип файла: {file_type}'}
        
        print(json.dumps(result, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({'error': str(e)}))
        sys.exit(1)
