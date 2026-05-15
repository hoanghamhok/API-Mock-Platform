import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

const allowedExtensions = ['.yaml', '.yml', '.json'];
const maxFileSizeBytes = 1024 * 1024;

interface UploadedSpecFile {
  originalname: string;
  size: number;
}

@Injectable()
export class SpecFileValidationPipe implements PipeTransform {
  transform(file: UploadedSpecFile) {
    if (!file) {
      throw new BadRequestException('Spec file is required');
    }

    const lowerName = file.originalname.toLowerCase();
    const validExtension = allowedExtensions.some((extension) => lowerName.endsWith(extension));
    if (!validExtension) {
      throw new BadRequestException('Only .yaml, .yml, and .json spec files are allowed');
    }

    if (file.size > maxFileSizeBytes) {
      throw new BadRequestException('Spec file must be 1MB or smaller');
    }

    return file;
  }
}
